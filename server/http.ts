import { randomUUID } from "node:crypto"
import type { IncomingMessage, ServerResponse } from "node:http"
import {
  createLabService,
  LabError,
  type Database,
  type Row,
} from "./lab-service.ts"

import { createPaymentService } from "./payment-service.ts"
import { createEventService } from "./event-service.ts"
import { createTeamAdminService } from "./team-admin-service.ts"
import { createTeamMentorService } from "./team-mentor-service.ts"
import { createBankResetService } from "./bank-reset-service.ts"
import { createQaService } from "./qa-service.ts"
import { releaseReport } from "./release-comparison.ts"
import { candidateRevision } from "./candidate-build.ts"
import { createRegressionSuiteService } from "./regression-suite-service.ts"
import { createCustomAutomationService } from "./custom-automation-service.ts"
import { createBlindCandidateService } from "./blind-candidate-service.ts"
import { createPracticeService } from "./practice-service.ts"
import { runConsistencyChecks } from "./consistency-service.ts"
import { readTrace } from "./trace-service.ts"
import { sqlSnapshot } from "./sql-snapshot-service.ts"

export type Endpoint = "auth" | "accounts" | "transactions" | "transfers" | "logs" | "cards" | "payments" | "exchange" | "scenarios" | "qa" | "reset" | "team" | "mentor" | "events" | "practice" | "sql-snapshot" | "trace" | "qa-checks" | "candidate" | "automation"
type ParsedRequest = IncomingMessage & { body?: unknown }
const cookieName = "fintest_session"
function sessionToken(req: IncomingMessage) {
  return (
    (req.headers.cookie ?? "")
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(cookieName + "="))
      ?.slice(cookieName.length + 1) ?? ""
  )
}
function cookie(token: string, secure: boolean, maxAge: number) {
  return `${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${
    secure ? "; Secure" : ""
  }`
}
async function body(req: ParsedRequest, maxBytes = 8192): Promise<Row> {
  if (!req.headers["content-type"]?.startsWith("application/json"))
    throw new LabError(415, "JSON_REQUIRED")
  let value = req.body
  if (value === undefined) {
    let raw = ""
    for await (const chunk of req) {
      raw += String(chunk)
      if (Buffer.byteLength(raw) > maxBytes)
        throw new LabError(413, "BODY_TOO_LARGE")
    }
    try {
      value = JSON.parse(raw)
    } catch {
      throw new LabError(400, "INVALID_JSON")
    }
  } else if (typeof value === "string") {
    try {
      value = JSON.parse(value)
    } catch {
      throw new LabError(400, "INVALID_JSON")
    }
  }
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Buffer.byteLength(JSON.stringify(value)) > maxBytes
  )
    throw new LabError(400, "INVALID_JSON")
  return value as Row
}

export function makeHandler(
  endpoint: Endpoint,
  db: Database,
  secure = process.env.VERCEL === "1",
  allowFaults = false,
) {
  const service = createLabService(db)
  const paymentService = createPaymentService(db)
  const qaService = createQaService(db)
  const resetBank = createBankResetService(db)
  const team = createTeamAdminService(db)
  const mentor = createTeamMentorService(db)
  const events = createEventService(db)
  const practice = createPracticeService(db)
  const candidate = createBlindCandidateService(db)
  const automation = createCustomAutomationService(db)
  const suites = createRegressionSuiteService(db)
  const faults =
    allowFaults &&
    process.env.VERCEL !== "1" &&
    process.env.VERCEL_ENV !== "production"
  return async function handler(req: IncomingMessage, res: ServerResponse) {
    const requestId = randomUUID()
    res.setHeader("Content-Type", "application/json; charset=utf-8")
    res.setHeader("Cache-Control", "no-store")
    res.setHeader("X-Request-ID", requestId)
    const send = (status: number, data: unknown) => {
      res.statusCode = status
      res.end(JSON.stringify(data))
    }
    try {
      const method = req.method ?? "GET"
      const allowed =
        endpoint === "auth"
          ? ["GET", "POST", "DELETE"]
          : ["transfers", "reset"].includes(endpoint)
            ? ["POST"]
            : [
                  "cards",
                  "payments",
                  "exchange",
                  "scenarios",
                  "qa",
                  "team",
                  "mentor",
                  "events",
                  "practice",
                  "candidate",
                  "automation",
                ].includes(endpoint)
              ? ["GET", "POST"]
              : ["GET"]
      if (!allowed.includes(method)) {
        res.setHeader("Allow", allowed.join(", "))
        throw new LabError(405, "METHOD_NOT_ALLOWED")
      }
      if (
        method !== "GET" &&
        req.headers.origin &&
        new URL(req.headers.origin).host !== req.headers.host
      )
        throw new LabError(403, "ORIGIN_NOT_ALLOWED")
      const token = sessionToken(req)
      if (endpoint === "auth") {
        if (method === "POST") {
          const input = await body(req)
          if (input.action !== "register" && input.action !== "login")
            throw new LabError(400, "INVALID_ACTION")
          const hosted =
            process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV)
          if (hosted && process.env.FINTEST_ENVIRONMENT !== "qa")
            throw new LabError(403, "PUBLIC_SIGNUP_DISABLED")
          const result = await (input.action === "register"
            ? service.register(input, hosted)
            : service.login(input, hosted))
          res.setHeader(
            "Set-Cookie",
            cookie(result.token, secure, 12 * 60 * 60),
          )
          return send(input.action === "register" ? 201 : 200, {
            data: result.user,
            meta: { requestId },
          })
        }
        if (method === "DELETE") {
          await service.logout(token)
          res.setHeader("Set-Cookie", cookie("", secure, 0))
          return send(200, { data: { signedOut: true }, meta: { requestId } })
        }
        return send(200, {
          data: await service.session(token),
          meta: { requestId },
        })
      }
      const user = await service.session(token)
      if (endpoint === "qa-checks") {
        if (
          new URL(req.url ?? "/api/qa-checks", "http://local").searchParams.size
        )
          throw new LabError(400, "CHECK_PARAMETERS_NOT_ALLOWED")
        return send(200, {
          data: await runConsistencyChecks(db, user.id),
          meta: { requestId },
        })
      }
      if (endpoint === "trace") {
        const query = new URL(req.url ?? "/api/trace", "http://local")
          .searchParams
        if (query.size !== 1 || !query.has("requestId"))
          throw new LabError(400, "INVALID_REQUEST_ID")
        return send(200, {
          data: await readTrace(db, user.id, query.get("requestId") ?? ""),
          meta: { requestId },
        })
      }
      if (endpoint === "sql-snapshot") {
        if (
          new URL(req.url ?? "/api/sql-snapshot", "http://local").searchParams
            .size
        )
          throw new LabError(400, "SNAPSHOT_PARAMETERS_NOT_ALLOWED")
        return send(200, {
          data: await sqlSnapshot(db, user.id),
          meta: { requestId },
        })
      }
      if (endpoint === "automation") {
        const query = new URL(req.url ?? "/api/automation", "http://local")
          .searchParams
        if (method === "GET") {
          if (
            query.size &&
            (query.size !== 1 ||
              !(
                query.has("runId") ||
                query.has("batchId") ||
                query.get("view") === "suites"
              ))
          )
            throw new LabError(400, "INVALID_AUTOMATION_VIEW")
          return send(200, {
            data: query.has("runId")
              ? await automation.get(user.id, query.get("runId") ?? "")
              : query.has("batchId")
                ? await suites.batch(user.id, query.get("batchId"))
                : query.get("view") === "suites"
                  ? await suites.list(user.id)
                  : await automation.overview(user.id),
            meta: { requestId },
          })
        }
        if (query.size) throw new LabError(400, "INVALID_AUTOMATION_VIEW")
        const input = await body(req, 16384)
        const result =
          input.action === "start"
            ? await automation.start(user.id, input, requestId)
            : input.action === "step"
              ? await automation.step(user.id, input, requestId)
              : input.action === "suite.create"
                ? {
                    status: 201,
                    data: await suites.create(user.id, input, requestId),
                  }
                : input.action === "suite.start"
                  ? { status: 200, data: await suites.start(user.id, input) }
                  : null
        if (!result) throw new LabError(400, "INVALID_AUTOMATION_ACTION")
        return send(result.status, { data: result.data, meta: { requestId } })
      }
      if (endpoint === "candidate") {
        const query = new URL(req.url ?? "/api/candidate", "http://local")
          .searchParams
        if (
          [...query.keys()].some(
            (key) => !["revision", "view"].includes(key),
          ) ||
          query.getAll("revision").length > 1 ||
          query.getAll("view").length > 1 ||
          (query.has("view") &&
            (method !== "GET" || query.get("view") !== "catalog"))
        )
          throw new LabError(400, "INVALID_CANDIDATE_VIEW")
        const revision = candidateRevision(query.get("revision"))
        if (method === "GET") {
          return send(200, {
            data:
              query.get("view") === "catalog"
                ? await candidate.catalog(user.id, user.role, revision)
                : await candidate.overview(user.id, revision),
            meta: { requestId },
          })
        }
        const result = await candidate.run(
          user.id,
          await body(req),
          requestId,
          revision,
        )
        return send(result.status, {
          data: result.data,
          ...(result.status >= 400 ? { error: result.data.error } : {}),
          meta: { requestId },
        })
      }
      if (endpoint === "practice") {
        if (method === "GET")
          return send(200, {
            data: await practice.overview(user.id),
            meta: { requestId },
          })
        const result = await practice.write(user.id, await body(req), requestId)
        return send(result.status, {
          data: result.data,
          ...(result.status >= 400 ? { error: result.data.error } : {}),
          meta: { requestId },
        })
      }
      if (endpoint === "events")
        return send(200, {
          data:
            method === "GET"
              ? await events.overview(user.id)
              : await events.act(user.id, await body(req), requestId),
          meta: { requestId },
        })
      if (endpoint === "team")
        return send(200, {
          data:
            method === "GET"
              ? await team.overview(user.id)
              : await team.write(user.id, await body(req), requestId),
          meta: { requestId },
        })
      if (endpoint === "mentor")
        return send(200, {
          data:
            method === "GET"
              ? await mentor.overview(user.id, user.role)
              : await mentor.write(user.id, await body(req), requestId),
          meta: { requestId },
        })
      if (endpoint === "reset")
        return send(200, {
          data: await resetBank(user.id, await body(req), requestId),
          meta: { requestId },
        })
      if (endpoint === "accounts")
        return send(200, {
          data: await service.accounts(user.id),
          meta: { requestId },
        })
      if (endpoint === "transactions")
        return send(200, {
          data: await service.transactions(user.id),
          meta: { requestId },
        })
      if (endpoint === "logs") {
        const query = new URL(req.url ?? "/api/logs", "http://local")
          .searchParams
        return send(200, {
          data: await service.logs(
            user.id,
            query.get("requestId") ?? "",
            query.get("action") ?? "",
          ),
          meta: { requestId },
        })
      }
      if (endpoint === "qa") {
        if (method === "GET") {
          const query = new URL(req.url ?? "/api/qa", "http://local")
            .searchParams
          const view = query.get("report")
          if (view !== null && view !== "release-readiness")
            throw new LabError(400, "INVALID_REPORT_VIEW")
          const workspace = await qaService.workspace(user.id)
          return send(200, {
            data:
              view === "release-readiness"
                ? releaseReport(
                    workspace,
                    query.get("releaseId"),
                    query.get("environment"),
                    query.getAll("requirementId"),
                    query.get("baselineReleaseId"),
                  )
                : workspace,
            meta: { requestId },
          })
        }
        return send(200, {
          data: await qaService.write(
            user.id,
            await body(req, 65536),
            requestId,
          ),
          meta: { requestId },
        })
      }
      if (endpoint === "cards") {
        if (method === "GET")
          return send(200, {
            data: await paymentService.cards(user.id),
            meta: { requestId },
          })
        const input = await body(req)
        return send(input.action === "create" ? 201 : 200, {
          data: await paymentService.card(user.id, input, requestId),
          meta: { requestId },
        })
      }
      if (endpoint === "payments") {
        if (method === "GET")
          return send(200, {
            data: await paymentService.payments(user.id),
            meta: { requestId },
          })
        const result = await paymentService.payment(
          user.id,
          await body(req),
          requestId,
          faults,
        )
        return send(result.replayed ? 200 : 201, {
          data: result,
          meta: { requestId },
        })
      }
      if (endpoint === "exchange") {
        if (method === "GET")
          return send(200, {
            data: await paymentService.exchanges(user.id),
            meta: { requestId },
          })
        const result = await paymentService.exchange(
          user.id,
          await body(req),
          requestId,
        )
        return send(result.replayed ? 200 : 201, {
          data: result,
          meta: { requestId },
        })
      }
      if (endpoint === "scenarios") {
        if (!faults) throw new LabError(404, "SCENARIOS_LOCAL_ONLY")
        const input = method === "POST" ? await body(req) : undefined
        if (method === "POST" && input?.mode === undefined)
          throw new LabError(400, "INVALID_SCENARIO")
        return send(200, {
          data: await paymentService.scenario(user.id, input?.mode),
          meta: { requestId },
        })
      }
      const result = await service.transfer(user.id, await body(req), requestId)
      return send(result.replayed ? 200 : 201, {
        data: result,
        meta: { requestId },
      })
    } catch (error) {
      if (error instanceof LabError)
        return send(error.status, { error: error.code, meta: { requestId } })
      console.error("FinTest request failed", {
        requestId,
        endpoint,
        code: (error as { code?: string }).code ?? "INTERNAL_ERROR",
      })
      return send(503, { error: "SERVICE_UNAVAILABLE", meta: { requestId } })
    }
  }
}
