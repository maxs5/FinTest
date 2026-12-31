export function buildIdentity() {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA
  return {
    environment:
      process.env.FINTEST_ENVIRONMENT === "qa"
        ? "QA"
        : process.env.VERCEL === "1"
          ? "UNKNOWN"
          : "LOCAL",
    deploymentEnvironment: process.env.VERCEL_ENV ?? null,
    commit: sha && /^[a-f0-9]{40}$/i.test(sha) ? sha : null,
  }
}
