import { useTranslation } from "../../i18n/Language"
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function TraceLink({ requestId }: { requestId: unknown }) {
  const tr = useTranslation()
  if (typeof requestId !== "string" || !uuid.test(requestId)) return null
  return (
    <a
      className="inline-block text-xs font-bold text-accent-strong underline-offset-2 hover:underline"
      href={"#/trace?requestId=" + encodeURIComponent(requestId)}
    >
      {tr("Open request trace")}
    </a>
  )
}
