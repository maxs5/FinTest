const profiles = Object.freeze({
  smoke: Object.freeze({vus:1,iterations:5}),
  load: Object.freeze({vus:5,iterations:10}),
})
export function performanceProfile(name) {
  if (typeof name !== "string" || !Object.hasOwn(profiles,name)) throw Error("Only smoke or load is supported")
  const {vus,iterations}=profiles[name]
  return {name,vus,iterations,expectedRequests:vus*iterations*2}
}
export function assertLocalPerformance(env) {
  if (env.VERCEL || env.VERCEL_ENV || env.FINTEST_ENVIRONMENT || env.DATABASE_URL || env.DB_URL || env.NEON_DATABASE_URL)
    throw Error("Performance lab requires a disposable local database; hosted/database configuration is refused")
}
