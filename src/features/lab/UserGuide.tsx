import { useContext, useState } from "react"
import { Download, ArrowRight } from "lucide-react"
import { LanguageContext, useTranslation } from "../../i18n/Language"
import { Button, Card, PageHeader } from "../../components/ui"
import type { PageId } from "../../components/AppShell"
import {
  guideMarkdown,
  guideSections,
  guideSource,
  guideText,
} from "./user-guide-content"

export function UserGuide({
  onNavigate,
}: {
  onNavigate: (id: PageId) => void
}) {
  const tr = useTranslation()
  const { language } = useContext(LanguageContext)
  const [selected, setSelected] = useState(guideSections[0].id)
  const section =
    guideSections.find((item) => item.id === selected) ?? guideSections[0]
  function download() {
    const url = URL.createObjectURL(
      new Blob([guideMarkdown(language)], {
        type: "text/markdown;charset=utf-8",
      }),
    )
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = "FinTest-user-guide-" + language + ".md"
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title={tr("FinTest user guide")}
        description={tr(
          "Follow the steps, open the working tools, and keep evidence. No hidden bug answers.",
        )}
        actions={
          <Button onClick={download}>
            <Download size={16} />
            {tr("Download complete guide")}
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <Card className="p-3">
          <nav aria-label={tr("Guide chapters")} className="grid gap-1">
            {guideSections.map((item, index) => (
              <button
                key={item.id}
                type="button"
                aria-current={selected === item.id ? "step" : undefined}
                onClick={() => setSelected(item.id)}
                className={
                  "rounded-lg p-2 text-left text-sm " +
                  (selected === item.id
                    ? "bg-accent/20 font-semibold"
                    : "hover:bg-canvas")
                }
              >
                {index + 1}. {guideText(item.title, language)}
              </button>
            ))}
          </nav>
        </Card>
        <Card className="min-w-0 space-y-4 p-5">
          <h2 className="font-display text-xl font-semibold">
            {guideText(section.title, language)}
          </h2>
          <ol className="space-y-4 pl-5 list-decimal">
            {section.steps.map((step, index) => (
              <li key={index} className="break-words text-sm leading-6">
                {guideText(step, language)}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            {section.pages.map(([id, label]) => (
              <Button
                key={id}
                variant="secondary"
                onClick={() => onNavigate(id)}
              >
                {tr(label)}
                <ArrowRight size={14} />
              </Button>
            ))}
          </div>
          {section.id === "api" && (
            <p>
              <a
                href="/postman/FinTest-QA.postman_collection.json"
                download
                className="text-accent-strong underline"
              >
                {tr("Download Postman collection")}
              </a>
              {" · "}
              <a href="/openapi.json" className="text-accent-strong underline">
                OpenAPI
              </a>
            </p>
          )}
          {section.docs && (
            <div className="flex flex-wrap gap-3 text-sm">
              <a
                href={guideSource}
                target="_blank"
                rel="noreferrer"
                className="text-accent-strong underline"
              >
                {tr("Training branch")}
              </a>
              {section.docs.map(([file, label]) => (
                <a
                  key={file}
                  href={guideSource + "/docs/" + file}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent-strong underline"
                >
                  {label}
                </a>
              ))}
              <a
                href="https://github.com/maxs5/FinTest/actions"
                target="_blank"
                rel="noreferrer"
                className="text-accent-strong underline"
              >
                GitHub Actions
              </a>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {guideSections.findIndex((item) => item.id === selected) > 0 && (
              <Button
                variant="secondary"
                onClick={() =>
                  setSelected(
                    guideSections[
                      guideSections.findIndex((item) => item.id === selected) -
                        1
                    ].id,
                  )
                }
              >
                {tr("Previous chapter")}
              </Button>
            )}
            {guideSections.findIndex((item) => item.id === selected) <
              guideSections.length - 1 && (
              <Button
                onClick={() =>
                  setSelected(
                    guideSections[
                      guideSections.findIndex((item) => item.id === selected) +
                        1
                    ].id,
                  )
                }
              >
                {tr("Next chapter")}
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
