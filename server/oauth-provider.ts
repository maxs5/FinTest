import { randomBytes, randomUUID, createHash } from "node:crypto"
import {
  InvalidClientMetadataError,
  InvalidGrantError,
  InvalidRequestError,
  InvalidScopeError,
  InvalidTokenError,
  AccessDeniedError,
} from "@modelcontextprotocol/sdk/server/auth/errors.js"
import type {
  OAuthServerProvider,
  AuthorizationParams,
} from "@modelcontextprotocol/sdk/server/auth/provider.js"
import type {
  OAuthClientInformationFull,
  OAuthTokenRevocationRequest,
} from "@modelcontextprotocol/sdk/shared/auth.js"
import type { Response } from "express"
import {
  createLabService,
  type Database,
  type Queryable,
  type Row,
} from "./lab-service.ts"

const hash = (v: string) => createHash("sha256").update(v).digest("hex")
const random = () => randomBytes(32).toString("hex")
const tokenPattern = /^[a-f0-9]{64}$/
const supported = ["qa:read", "qa:write"]
const html = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] ?? c,
  )
const strings = (value: unknown) =>
  Array.isArray(value) ? value.map(String) : []
type OAuthRow = Row & {
  client_id: string
  user_id: string
  resource: string
  scopes: string[]
  grant_id: string
  redirect_uri: string
  challenge: string
}
export function createOAuthProvider(
  db: Database,
  origin: string,
  redirects: string[],
  secure: boolean,
) {
  const resource = origin + "/mcp"
  const service = createLabService(db)
  const checkResource = (value?: URL) => {
    if (value?.href !== resource)
      throw new InvalidRequestError("Exact resource indicator required")
  }
  async function issued(
    tx: Queryable,
    row: OAuthRow,
    grantId: string,
    scopes: string[],
  ) {
    const access = random(),
      refresh = random()
    await tx.query(
      "INSERT INTO qa_oauth_tokens(token_hash,grant_id,client_id,user_id,kind,resource,scopes,expires_at) VALUES($1,$3,$4,$5,'access',$6,$7,NOW()+INTERVAL '1 hour'),($2,$3,$4,$5,'refresh',$6,$7,NOW()+INTERVAL '7 days')",
      [
        hash(access),
        hash(refresh),
        grantId,
        row.client_id,
        row.user_id,
        resource,
        scopes,
      ],
    )
    return {
      access_token: access,
      token_type: "Bearer",
      expires_in: 3600,
      refresh_token: refresh,
      scope: scopes.join(" "),
    }
  }
  const provider: OAuthServerProvider = {
    clientsStore: {
      async getClient(clientId) {
        const { rows } = await db.query(
          "SELECT metadata FROM qa_oauth_clients WHERE client_id=$1 AND expires_at>NOW()",
          [clientId],
        )
        return rows[0]?.metadata as OAuthClientInformationFull | undefined
      },
      async registerClient(client) {
        if (
          client.token_endpoint_auth_method !== "none" ||
          !client.redirect_uris.length ||
          client.redirect_uris.length > 3 ||
          client.redirect_uris.some((uri) => !redirects.includes(uri)) ||
          client.grant_types?.some(
            (x) => !["authorization_code", "refresh_token"].includes(x),
          ) ||
          client.response_types?.some((x) => x !== "code")
        )
          throw new InvalidClientMetadataError(
            "Public PKCE client and approved exact redirect URI required",
          )
        const id = randomUUID()
        const metadata: OAuthClientInformationFull = {
          client_id: id,
          client_id_issued_at: Math.floor(Date.now() / 1000),
          client_name: String(client.client_name ?? "QA agent").slice(0, 80),
          redirect_uris: client.redirect_uris,
          token_endpoint_auth_method: "none",
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          scope: supported.join(" "),
        }
        await db.transaction(async (tx) => {
          await tx.query(
            "LOCK TABLE qa_oauth_clients IN SHARE ROW EXCLUSIVE MODE",
          )
          await tx.query("DELETE FROM qa_oauth_pending WHERE expires_at<NOW()")
          const { rows } = await tx.query<{ n: number }>(
            "SELECT count(*)::int n FROM qa_oauth_clients",
          )
          if (rows[0].n >= 150)
            throw new InvalidClientMetadataError("Registration quota reached")
          await tx.query(
            "INSERT INTO qa_oauth_clients(client_id,metadata,expires_at) VALUES($1,$2::jsonb,NOW()+INTERVAL '30 days')",
            [id, JSON.stringify(metadata)],
          )
        })
        return metadata
      },
    },
    async authorize(
      client: OAuthClientInformationFull,
      params: AuthorizationParams,
      res: Response,
    ) {
      checkResource(params.resource)
      if (
        !redirects.includes(params.redirectUri) ||
        !client.redirect_uris.includes(params.redirectUri) ||
        !/^[-_A-Za-z0-9]{43}$/.test(params.codeChallenge) ||
        !params.state ||
        params.state.length > 512
      )
        throw new InvalidRequestError("Invalid authorization request")
      const scopes = params.scopes?.length ? params.scopes : ["qa:read"]
      if (
        scopes.some((s) => !supported.includes(s)) ||
        !scopes.includes("qa:read")
      )
        throw new InvalidScopeError("Unsupported or missing read scope")
      const request = random(),
        csrf = random()
      await db.transaction(async (tx) => {
        await tx.query(
          "SELECT client_id FROM qa_oauth_clients WHERE client_id=$1 FOR UPDATE",
          [client.client_id],
        )
        await tx.query(
          "DELETE FROM qa_oauth_pending WHERE expires_at<NOW() AND client_id=$1",
          [client.client_id],
        )
        const { rows } = await tx.query<{ n: number }>(
          "SELECT count(*)::int n FROM qa_oauth_pending WHERE client_id=$1",
          [client.client_id],
        )
        if (rows[0].n >= 25)
          throw new InvalidRequestError("Too many pending authorizations")
        await tx.query(
          "INSERT INTO qa_oauth_pending(request_hash,csrf_hash,client_id,redirect_uri,state,challenge,resource,scopes,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,NOW()+INTERVAL '5 minutes')",
          [
            hash(request),
            hash(csrf),
            client.client_id,
            params.redirectUri,
            params.state,
            params.codeChallenge,
            resource,
            [...new Set(scopes)],
          ],
        )
      })
      res.setHeader("Cache-Control", "no-store")
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      )
      res.setHeader("Referrer-Policy", "no-referrer")
      res.cookie("fintest_oauth_csrf", csrf, {
        httpOnly: true,
        secure,
        sameSite: "lax",
        maxAge: 300000,
        path: "/oauth/consent",
      })
      res
        .type("html")
        .send(
          '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FinTest consent</title><main style="max-width:36rem;margin:2rem auto;font:16px system-ui"><h1>Connect QA agent</h1><p>Client: ' +
            html(client.client_name ?? "QA agent") +
            "</p><p>Redirect: " +
            html(params.redirectUri) +
            "</p><p>Permissions: " +
            html(scopes.join(", ")) +
            '</p><p>Use only your invited synthetic .test learner account. Never enter real credentials.</p><form method="post" action="/oauth/consent"><input type="hidden" name="request" value="' +
            request +
            '"><label>Practice email <input type="email" name="email" required></label><br><label>Practice password <input type="password" name="password" required></label><p><button type="submit" name="decision" value="approve_read">Read only</button> ' +
            (scopes.includes("qa:write")
              ? '<button type="submit" name="decision" value="approve">Authorize read and write</button> '
              : "") +
            '<button type="submit" name="decision" value="deny" formnovalidate>Cancel</button></p></form></main></html>',
        )
    },
    async challengeForAuthorizationCode(client, code) {
      if (!tokenPattern.test(code)) throw new InvalidGrantError("Invalid code")
      const { rows } = await db.query(
        "SELECT challenge FROM qa_oauth_codes WHERE code_hash=$1 AND client_id=$2 AND consumed_at IS NULL AND expires_at>NOW()",
        [hash(code), client.client_id],
      )
      if (!rows.length) throw new InvalidGrantError("Invalid code")
      return String(rows[0].challenge)
    },
    async exchangeAuthorizationCode(
      client,
      code,
      _verifier,
      redirectUri,
      target,
    ) {
      checkResource(target)
      if (!tokenPattern.test(code)) throw new InvalidGrantError("Invalid code")
      return db.transaction(async (tx) => {
        const { rows } = await tx.query<OAuthRow>(
          "UPDATE qa_oauth_codes SET consumed_at=NOW() WHERE code_hash=$1 AND client_id=$2 AND redirect_uri=$3 AND resource=$4 AND consumed_at IS NULL AND expires_at>NOW() RETURNING *",
          [hash(code), client.client_id, redirectUri ?? "", resource],
        )
        if (!rows.length)
          throw new InvalidGrantError("Invalid code or redirect")
        return issued(tx, rows[0], randomUUID(), strings(rows[0].scopes))
      })
    },
    async exchangeRefreshToken(client, refresh, scopes, target) {
      if (target) checkResource(target)
      if (!tokenPattern.test(refresh))
        throw new InvalidGrantError("Invalid refresh token")
      const result = await db.transaction(async (tx) => {
        const { rows } = await tx.query<OAuthRow>(
          "SELECT * FROM qa_oauth_tokens WHERE token_hash=$1 AND client_id=$2 AND kind='refresh' AND resource=$3 AND expires_at>NOW() FOR UPDATE",
          [hash(refresh), client.client_id, resource],
        )
        if (!rows.length) throw new InvalidGrantError("Invalid refresh token")
        const row = rows[0],
          granted = strings(row.scopes)
        if (row.revoked_at) {
          await tx.query(
            "UPDATE qa_oauth_tokens SET revoked_at=COALESCE(revoked_at,NOW()) WHERE grant_id=$1",
            [row.grant_id],
          )
          return null
        }
        const requested = scopes?.length ? scopes : granted
        if (requested.some((s) => !granted.includes(s)))
          throw new InvalidScopeError("Scope escalation denied")
        const active = await tx.query(
          "SELECT id FROM users WHERE id=$1 AND status='ACTIVE'",
          [row.user_id],
        )
        if (!active.rows.length) throw new InvalidGrantError("Learner inactive")
        await tx.query(
          "UPDATE qa_oauth_tokens SET revoked_at=COALESCE(revoked_at,NOW()) WHERE grant_id=$1",
          [row.grant_id],
        )
        return issued(tx, row, row.grant_id, requested)
      })
      if (!result) throw new InvalidGrantError("Refresh replay; grant revoked")
      return result
    },
    async verifyAccessToken(token) {
      if (!tokenPattern.test(token))
        throw new InvalidTokenError("Invalid token")
      const { rows } = await db.query<OAuthRow>(
        "SELECT t.*,extract(epoch FROM t.expires_at)::int AS expires FROM qa_oauth_tokens t JOIN users u ON u.id=t.user_id JOIN qa_oauth_clients c ON c.client_id=t.client_id WHERE t.token_hash=$1 AND t.kind='access' AND t.resource=$2 AND t.revoked_at IS NULL AND t.expires_at>NOW() AND c.expires_at>NOW() AND u.status='ACTIVE' AND EXISTS(SELECT 1 FROM lab_recipients WHERE user_id=u.id)",
        [hash(token), resource],
      )
      if (!rows.length) throw new InvalidTokenError("Invalid or expired token")
      return {
        token,
        clientId: rows[0].client_id,
        scopes: strings(rows[0].scopes),
        resource: new URL(resource),
        expiresAt: Number(rows[0].expires),
        extra: { userId: rows[0].user_id },
      }
    },
    async revokeToken(client, request: OAuthTokenRevocationRequest) {
      if (tokenPattern.test(request.token))
        await db.query(
          "UPDATE qa_oauth_tokens SET revoked_at=COALESCE(revoked_at,NOW()) WHERE grant_id IN (SELECT grant_id FROM qa_oauth_tokens WHERE token_hash=$1 AND client_id=$2)",
          [hash(request.token), client.client_id],
        )
    },
  }
  async function consent(input: Row, csrf: string) {
    const request = String(input.request ?? "")
    if (!tokenPattern.test(request) || !tokenPattern.test(csrf))
      throw new AccessDeniedError("Invalid consent request")
    const { rows } = await db.query<OAuthRow>(
      "SELECT * FROM qa_oauth_pending WHERE request_hash=$1 AND csrf_hash=$2 AND expires_at>NOW()",
      [hash(request), hash(csrf)],
    )
    if (!rows.length) throw new AccessDeniedError("Expired consent")
    const pending = rows[0]
    if (
      !redirects.includes(pending.redirect_uri) ||
      pending.resource !== resource
    )
      throw new AccessDeniedError("Invalid target")
    if (
      input.decision !== "approve" &&
      input.decision !== "approve_read" &&
      input.decision !== "deny"
    )
      throw new AccessDeniedError("Explicit consent required")
    const user =
      input.decision === "deny" ? null : await service.authenticate(input, true)
    return db.transaction(async (tx) => {
      const { rows: consumed } = await tx.query<OAuthRow>(
        "DELETE FROM qa_oauth_pending WHERE request_hash=$1 AND csrf_hash=$2 AND expires_at>NOW() RETURNING *",
        [hash(request), hash(csrf)],
      )
      if (!consumed.length) throw new AccessDeniedError("Consent already used")
      const row = consumed[0],
        destination = new URL(row.redirect_uri)
      destination.searchParams.set("state", String(row.state))
      destination.searchParams.set("iss", new URL(origin).href)
      if (!user) {
        destination.searchParams.set("error", "access_denied")
        return destination.href
      }
      const code = random()
      await tx.query(
        "INSERT INTO qa_oauth_codes(code_hash,client_id,user_id,redirect_uri,challenge,resource,scopes,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,NOW()+INTERVAL '5 minutes')",
        [
          hash(code),
          row.client_id,
          user.id,
          row.redirect_uri,
          row.challenge,
          resource,
          input.decision === "approve_read" ? ["qa:read"] : row.scopes,
        ],
      )
      destination.searchParams.set("code", code)
      return destination.href
    })
  }
  return { provider, consent, resource, supported }
}
