// Structured Node test reporter. Never claims success without actual test events.
export default async function* report(source) {
  const checks = []
  for await (const event of source) {
    if (event.type === "test:pass" || event.type === "test:fail") {
      const { name, details, nesting, skip, todo } = event.data
      if (nesting !== 0 || details?.type === "suite") continue
      const error = details?.error
      checks.push({
        name,
        status: skip || todo ? "skipped" : event.type === "test:pass" ? "passed" : "failed",
        durationMs: details?.duration_ms ?? null,
        ...(error ? { error: String(error.message ?? error) } : {}),
      })
    }
  }
  const passed = checks.filter(c=>c.status==="passed").length
  const skipped=checks.filter(c=>c.status==="skipped").length
  yield JSON.stringify({checks,summary:{total:checks.length,passed,failed:checks.length-passed-skipped,skipped}},null,2)+"\n"
}
