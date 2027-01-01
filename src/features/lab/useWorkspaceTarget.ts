import { useEffect, useState } from "react"
const target = () =>
  new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("item")
export function useWorkspaceTarget(ready: boolean) {
  const [id, setId] = useState(target)
  useEffect(() => {
    function change() {
      setId(target())
    }
    window.addEventListener("hashchange", change)
    return () => window.removeEventListener("hashchange", change)
  }, [])
  useEffect(() => {
    if (!ready || !id || !/^[a-f0-9-]{36}$/i.test(id)) return
    const frame = requestAnimationFrame(() =>
      document
        .getElementById("item-" + id)
        ?.scrollIntoView({ block: "center" }),
    )
    return () => cancelAnimationFrame(frame)
  }, [id, ready])
  return id
}
