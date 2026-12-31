export interface QaConfig {
  url: string
  host: string
  database: string
  instanceId: string
  origin: string
  redirects: string[]
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function requireQaConfig(
  env: NodeJS.ProcessEnv = process.env,
): QaConfig {
  if (env.FINTEST_ENVIRONMENT !== "qa")
    throw new Error("QA_ENVIRONMENT_REQUIRED")
  // A native Neon integration can supply its own independent host/database
  // settings. Trust them only when the pinned, separately verified project ID
  // matches. Explicit manual settings remain authoritative.
  const expectedNeonProject = env.FINTEST_QA_EXPECTED_NEON_PROJECT_ID
  if (
    expectedNeonProject &&
    expectedNeonProject !== env.FINTEST_QA_NEON_PROJECT_ID
  )
    throw new Error("QA_NEON_PROJECT_MISMATCH")
  const url = env.FINTEST_QA_DATABASE_URL,
    host =
      env.FINTEST_QA_DB_HOST ??
      (expectedNeonProject ? env.FINTEST_QA_PGHOST : undefined),
    database =
      env.FINTEST_QA_DB_NAME ??
      (expectedNeonProject ? env.FINTEST_QA_PGDATABASE : undefined),
    instanceId = env.FINTEST_QA_INSTANCE_ID,
    origin = env.FINTEST_QA_ORIGIN
  if (
    !url ||
    !host ||
    !database ||
    !instanceId ||
    !uuid.test(instanceId) ||
    !origin
  )
    throw new Error("QA_CONFIG_REQUIRED")
  const db = new URL(url),
    site = new URL(origin)
  if (
    !["postgres:", "postgresql:"].includes(db.protocol) ||
    db.hostname !== host ||
    decodeURIComponent(db.pathname.slice(1)) !== database ||
    (db.port && db.port !== "5432") ||
    db.searchParams.get("sslmode") !== "require"
  )
    throw new Error("QA_DATABASE_TARGET_MISMATCH")
  if (env.DATABASE_URL) {
    const old = new URL(env.DATABASE_URL)
    const normalize = (name: string) => name.replace("-pooler.", ".")
    if (
      normalize(old.hostname) === normalize(db.hostname) &&
      old.pathname === db.pathname
    )
      throw new Error("QA_DATABASE_MUST_BE_SEPARATE")
  }
  if (
    site.protocol !== "https:" ||
    site.origin !== origin ||
    site.username ||
    site.password
  )
    throw new Error("QA_ORIGIN_INVALID")
  const redirects = (env.FINTEST_OAUTH_REDIRECT_URIS ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
  if (
    redirects.some((x) => {
      try {
        const u = new URL(x)
        return (
          (u.protocol !== "https:" &&
            !(
              u.protocol === "http:" &&
              ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) &&
              u.port
            )) ||
          Boolean(u.username || u.password || u.hash)
        )
      } catch {
        return true
      }
    })
  )
    throw new Error("QA_REDIRECT_CONFIG_INVALID")
  return { url, host, database, instanceId, origin, redirects }
}
