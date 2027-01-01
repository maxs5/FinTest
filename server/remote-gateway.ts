import express, { type Request, type Response } from "express"
import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js"
import {
  mcpAuthRouter,
  createOAuthMetadata,
  getOAuthProtectedResourceMetadataUrl,
} from "@modelcontextprotocol/sdk/server/auth/router.js"
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js"
import { z } from "zod"
import { createOAuthProvider } from "./oauth-provider.ts"
import { createQaService } from "./qa-service.ts"
import { releaseEnvironments } from "./release-readiness.ts"
import { releaseReport } from "./release-comparison.ts"
import { createRegressionSuiteService } from "./regression-suite-service.ts"
import { createCustomAutomationService } from "./custom-automation-service.ts"
import {
  designSpecSchema,
  generateTestDesign,
  DesignError,
} from "../shared/test-design.ts"
import { automationPlanMcpSchema } from "../shared/custom-automation-mcp.ts"
import {
  candidateOperations,
  candidateRequirements,
} from "../shared/blind-candidate-contract.ts"
import { candidateRevisions } from "../shared/candidate-revisions.ts"
import { createPracticeService } from "./practice-service.ts"
import { readTrace } from "./trace-service.ts"
import { runConsistencyChecks } from "./consistency-service.ts"
import { LabError, type Database, type Row } from "./lab-service.ts"

const id = z.string().uuid(),
  short = z.string().trim().min(1).max(160),
  long = z.string().trim().min(1).max(4000),
  optional = z.string().max(4000).optional()
const taskKey = z.string().regex(/^[A-Z]+-[0-9]{3}$/)
const severity = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"])
const reportSchema = z.object({
  runId: id,
  suite: z.enum([
    "regression",
    "browser",
    "mcp",
    "kafka",
    "logs",
    "performance",
    "security",
    "correlation",
  ]),
  environment: z.literal("local-disposable-pglite"),
  checks: z
    .array(
      z.object({
        name: z.string().min(1).max(500),
        status: z.enum(["passed", "failed", "skipped"]),
        durationMs: z.number().min(0).max(2147483647).nullable().optional(),
        error: z.string().max(2000).optional(),
        evidence: z.string().max(2000).optional(),
      }),
    )
    .min(1)
    .max(100),
})
function makeRemoteServer(db: Database, user: string, scopes: string[]) {
  const service = createQaService(db),
    practice = createPracticeService(db),
    automation = createCustomAutomationService(db),
    suites = createRegressionSuiteService(db),
    server = new McpServer({ name: "fintest-qa-remote", version: "0.4.0" })
  const result = (data: Record<string, unknown>) => ({
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    structuredContent: data,
  })
  function tool(
    name: string,
    description: string,
    schema: z.ZodRawShape,
    operation: (args: Row) => Promise<Record<string, unknown>>,
    write = false,
  ) {
    server.registerTool(
      name,
      {
        description,
        inputSchema: schema,
        annotations: {
          readOnlyHint: !write,
          destructiveHint: false,
          openWorldHint: false,
        },
      },
      async (args) => {
        if (write && !scopes.includes("qa:write"))
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: "qa:write scope required; reconnect with explicit learner consent",
              },
            ],
          }
        try {
          return result(await operation(args as Row))
        } catch (e) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  e instanceof LabError
                    ? e.code
                    : e instanceof DesignError
                      ? e.message
                      : "TOOL_FAILED",
              },
            ],
          }
        }
      },
    )
  }
  const write = async (action: string, args: Row) => {
    const requestId = randomUUID()
    return {
      data: await service.write(user, { action, ...args }, requestId),
      requestId,
    }
  }
  const practiceAction = async (action: string, args: Row) => {
    const requestId = randomUUID()
    const response = await practice.write(user, { action, ...args }, requestId)
    return { httpStatus: response.status, data: response.data, requestId }
  }
  tool(
    "qa_capabilities",
    "Remote QA tools. No arbitrary shell, SQL or test execution against hosted data.",
    {},
    async () => ({
      environment: "qa",
      scopes,
      automation:
        "Run scoped consistency checks, custom automation plans and isolated candidate requests. Remote plan steps use MCP contract-equivalent statuses, not separate HTTP requests or browser tests. Execute disposable full suites locally/CI.",
    }),
  )
  tool("qa_read_contract", "Read the OpenAPI contract", {}, async () => ({
    openapi: JSON.parse(
      await readFile(
        new URL("../public/openapi.json", import.meta.url),
        "utf8",
      ),
    ),
  }))
  tool(
    "qa_workspace",
    "Read only the authenticated learner's QA workspace",
    {},
    async () => ({ data: await service.workspace(user) }),
  )
  tool(
    "qa_release_readiness",
    "Read-only release coverage and optional baseline comparison for owned requirements and one declared environment. Never authorizes deployment.",
    {
      releaseId: id,
      environment: z.enum(releaseEnvironments),
      requirementIds: z.array(id).min(1).max(60),
      baselineReleaseId: id.optional(),
    },
    async (args) => ({
      data: releaseReport(
        await service.workspace(user),
        args.releaseId,
        args.environment,
        args.requirementIds,
        args.baselineReleaseId,
      ),
    }),
  )
  tool(
    "qa_read_trace",
    "Read scoped request and ledger evidence; no inferred statuses",
    { requestId: id },
    async (args) => ({
      data: await readTrace(db, user, String(args.requestId)),
    }),
  )
  tool(
    "qa_run_consistency",
    "Read-only SQL checks of your own current bank",
    {},
    async () => ({ data: await runConsistencyChecks(db, user) }),
  )
  tool(
    "qa_list_practice",
    "Read owned practice tasks, progress and evidence",
    {},
    async () => ({ data: await practice.overview(user) }),
  )
  tool(
    "qa_start_ticket",
    "Start an isolated practice task",
    { taskKey },
    (args) => practiceAction("start", args),
    true,
  )
  tool(
    "qa_candidate_request",
    "Execute one isolated candidate request; returns observed HTTP-equivalent status and actual stored evidence, never touches bank balances",
    {
      taskKey,
      amount: z.string().min(1).max(32),
      idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
    },
    (args) => practiceAction("sandbox.run", args),
    true,
  )
  tool(
    "qa_submit_ticket",
    "Submit a linked manual result and optional bug; not an automatic pass",
    { taskKey, resultId: id, bugId: id.optional() },
    (args) => practiceAction("submit", args),
    true,
  )
  tool(
    "qa_design_generate",
    "Generate boundary, equivalence, decision, state or pairwise test data from explicit input. No execution, hidden answers or expected outcomes.",
    { spec: designSpecSchema },
    async (a) => ({ data: generateTestDesign(a.spec) }),
  )
  tool(
    "qa_candidate_requirements",
    "Read public candidate requirements and operation templates, without answer key or defect list.",
    {},
    async () => ({
      data: {
        revisions: candidateRevisions,
        requirements: candidateRequirements,
        templates: candidateOperations,
      },
    }),
  )
  tool(
    "qa_automation_list",
    "List own custom automated scenarios and results.",
    {},
    async () => ({ data: await automation.overview(user) }),
  )
  tool(
    "qa_automation_read",
    "Read an owned automation report, actual observations, assertions, revision and per-step transport.",
    { runId: id },
    async (a) => ({ data: await automation.get(user, String(a.runId)) }),
  )
  tool(
    "qa_automation_start",
    "Start an immutable validated plan with fresh isolated fictional data. Does not change the bank.",
    { plan: automationPlanMcpSchema },
    async (a) => {
      const requestId = randomUUID()
      const r = await automation.start(
        user,
        { action: "start", plan: a.plan },
        requestId,
        "MCP",
      )
      return { data: r.data, requestId }
    },
    true,
  )
  tool(
    "qa_automation_step",
    "Execute exactly the next step in an owned plan and record observations. candidateStatus is engine HTTP-equivalent, not observed network HTTP; UI checks are skipped.",
    { runId: id, index: z.number().int().min(0).max(7) },
    async (a) => {
      const requestId = randomUUID()
      const r = await automation.step(
        user,
        { action: "step", ...a },
        requestId,
        "MCP",
      )
      return {
        data: r.data,
        candidateStatus: r.status,
        transport: "MCP",
        requestId,
      }
    },
    true,
  )
  tool(
    "qa_suite_list",
    "List own regression suites and durable batch references.",
    {},
    async () => ({ data: await suites.list(user) }),
  )
  tool(
    "qa_suite_read",
    "Read own batch progress and actual constituent reports.",
    { batchId: id },
    async (a) => ({ data: await suites.batch(user, a.batchId) }),
  )
  tool(
    "qa_suite_create",
    "Save one to five completed owned plans as an immutable regression suite.",
    {
      name: z.string().min(1).max(80),
      sourceRunIds: z.array(id).min(1).max(5),
    },
    async (a) => ({
      data: await suites.create(
        user,
        { action: "suite.create", ...a },
        randomUUID(),
      ),
    }),
    true,
  )
  tool(
    "qa_suite_start",
    "Atomically reserve fresh isolated runs for a saved suite. Replay the same executionKey to recover the batch; execute each run with qa_automation_step.",
    { suiteId: id, revision: z.enum(candidateRevisions), executionKey: id },
    async (a) => ({
      data: await suites.start(user, { action: "suite.start", ...a }, "MCP"),
    }),
    true,
  )
  tool(
    "qa_automation_import",
    "Link a completed owned server-recorded report to a case and optional release. Status is derived from evidence, not supplied. Partial is BLOCKED.",
    { runId: id, caseId: id, releaseId: id.optional() },
    (a) => write("automation.import", a),
    true,
  )
  tool(
    "qa_create_requirement",
    "Create draft requirement",
    { title: short, specification: long },
    (a) => write("requirement.create", a),
    true,
  )
  tool(
    "qa_set_requirement_status",
    "Set requirement status",
    { id, status: z.enum(["DRAFT", "READY"]) },
    (a) => write("requirement.status", a),
    true,
  )
  tool(
    "qa_create_case",
    "Create linked test case",
    {
      requirementId: id,
      title: short,
      preconditions: optional,
      steps: long,
      expected: long,
      postconditions: optional,
      priority: severity,
      automationRef: z.string().max(500).optional(),
    },
    (a) => write("case.create", a),
    true,
  )
  tool(
    "qa_create_release",
    "Create test plan, never deployment",
    { title: short, notes: optional },
    (a) => write("release.create", a),
    true,
  )
  tool(
    "qa_create_run",
    "Create manual run",
    {
      title: short,
      environment: z.enum(["LOCAL", "QA", "STAGE"]),
      releaseId: id.optional(),
    },
    (a) => write("run.create", a),
    true,
  )
  tool(
    "qa_record_result",
    "Record supplied manual evidence",
    {
      runId: id,
      caseId: id,
      status: z.enum(["PASSED", "FAILED", "BLOCKED", "SKIPPED"]),
      evidence: z.string().max(2000).optional(),
      requestId: id.optional(),
    },
    (a) => write("result.record", a),
    true,
  )
  tool(
    "qa_create_bug",
    "Create defect from a failed result",
    {
      resultId: id,
      title: short,
      steps: long,
      expected: long,
      actual: long,
      severity,
    },
    (a) => write("bug.create", a),
    true,
  )
  tool(
    "qa_update_bug_status",
    "Move defect status; verification requires later passed retest",
    {
      id,
      status: z.enum(["OPEN", "IN_PROGRESS", "FIXED", "VERIFIED"]),
      retestResultId: id.optional(),
    },
    (a) => write("bug.status", a),
    true,
  )
  tool(
    "qa_import_report",
    "Import actual externally executed JSON test report as supplied, unverified evidence",
    { report: reportSchema, releaseId: id.optional() },
    (a) => write("report.import", a),
    true,
  )
  return server
}
export function createRemoteGateway(
  db: Database,
  origin: string,
  redirects: string[],
  secure = true,
) {
  const app = express()
  app.disable("x-powered-by")
  const { provider, consent, resource, supported } = createOAuthProvider(
    db,
    origin,
    redirects,
    secure,
  )
  const issuer = new URL(origin),
    resourceUrl = new URL(resource)
  const options = {
    provider,
    issuerUrl: issuer,
    resourceServerUrl: resourceUrl,
    scopesSupported: supported,
    resourceName: "FinTest private QA",
  }
  app.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store")
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("Referrer-Policy", "no-referrer")
    if (req.headers.host !== issuer.host) {
      res.status(400).json({ error: "INVALID_HOST" })
      return
    }
    next()
  })
  // SDK metadata defaults also advertise confidential client auth; our DCR permits public PKCE only.
  app.get("/.well-known/oauth-authorization-server", (_req, res) =>
    res.json({
      ...createOAuthMetadata(options),
      authorization_response_iss_parameter_supported: true,
      token_endpoint_auth_methods_supported: ["none"],
      revocation_endpoint_auth_methods_supported: ["none"],
    }),
  )
  app.use(mcpAuthRouter(options))
  app.post(
    "/oauth/consent",
    express.urlencoded({ extended: false, limit: "8kb" }),
    async (req, res) => {
      if (req.headers.origin !== origin) {
        res.status(403).send("Invalid consent origin")
        return
      }
      const csrf =
        req.headers.cookie
          ?.split(";")
          .map((c) => c.trim())
          .find((c) => c.startsWith("fintest_oauth_csrf="))
          ?.split("=")[1] ?? ""
      try {
        const url = await consent(req.body ?? {}, csrf)
        res.clearCookie("fintest_oauth_csrf", {
          path: "/oauth/consent",
          sameSite: "lax",
          secure,
          httpOnly: true,
        })
        res.redirect(303, url)
      } catch {
        res
          .status(403)
          .type("text")
          .send(
            "Consent failed or expired. Return to the AI client and start again.",
          )
      }
    },
  )
  const allowedOrigins = new Set([
    origin,
    ...redirects.map((x) => new URL(x).origin),
  ])
  app.use("/mcp", (req, res, next) => {
    const requestOrigin = req.headers.origin
    if (requestOrigin && !allowedOrigins.has(requestOrigin)) {
      res.status(403).json({ error: "INVALID_ORIGIN" })
      return
    }
    if (requestOrigin) {
      res.setHeader("Access-Control-Allow-Origin", requestOrigin)
      res.setHeader("Vary", "Origin")
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Authorization,Content-Type,Accept,MCP-Protocol-Version,Mcp-Session-Id",
      )
      res.setHeader("Access-Control-Allow-Methods", "POST,GET,OPTIONS")
      res.setHeader(
        "Access-Control-Expose-Headers",
        "WWW-Authenticate,Mcp-Session-Id",
      )
    }
    if (req.method === "OPTIONS") {
      res.status(204).end()
      return
    }
    next()
  })
  app.use(
    "/mcp",
    requireBearerAuth({
      verifier: provider,
      // Discover both available scopes; the learner explicitly chooses read-only or write at consent.
      resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(resourceUrl),
      expectedResource: resourceUrl,
    }),
  )
  app.post(
    "/mcp",
    express.json({ limit: "64kb" }),
    async (req: Request, res: Response) => {
      if (!req.auth?.scopes.includes("qa:read")) {
        res.setHeader(
          "WWW-Authenticate",
          `Bearer error="insufficient_scope", scope="qa:read", resource_metadata="${getOAuthProtectedResourceMetadataUrl(resourceUrl)}"`,
        )
        res.status(403).json({ error: "insufficient_scope" })
        return
      }
      const user = req.auth?.extra?.userId
      if (typeof user !== "string") {
        res.status(401).json({ error: "UNAUTHENTICATED" })
        return
      }
      const server = makeRemoteServer(db, user, req.auth?.scopes ?? [])
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      })
      res.on("close", () => {
        void transport.close()
        void server.close()
      })
      try {
        await server.connect(transport)
        await transport.handleRequest(req, res, req.body)
      } catch {
        if (!res.headersSent) res.status(500).json({
            jsonrpc: "2.0",
            error: { code: -32603, message: "Internal MCP error" },
            id: null,
          })
      }
    },
  )
  app.all("/mcp", (_req, res) => {
    res.setHeader("Allow", "POST, OPTIONS")
    res.status(405).end()
  })
  return app
}
