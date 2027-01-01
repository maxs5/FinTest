import { useContext, useEffect, useState } from "react"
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

import { exercises } from "./handbook-exercises"
import { HandbookExercise } from "./HandbookExercise"

function chapterFromHash() {
  const id = new URLSearchParams(window.location.hash.split("?")[1] ?? "").get(
    "item",
  )
  return guideSections.some((section) => section.id === id)
    ? String(id)
    : guideSections[0].id
}

export function UserGuide({
  onNavigate,
}: {
  onNavigate: (id: PageId, itemId?: string) => void
}) {
  const tr = useTranslation()
  const { language } = useContext(LanguageContext)
  const [selected, setSelected] = useState(chapterFromHash)
  const [search, setSearch] = useState("")
  const ru = language === "ru"
  useEffect(() => {
    const sync = () => setSelected(chapterFromHash())
    window.addEventListener("hashchange", sync)
    return () => window.removeEventListener("hashchange", sync)
  }, [])
  const found = guideSections.filter(
    (item) =>
      !search.trim() ||
      (
        guideText(item.title, language) +
        " " +
        exercises
          .filter((exercise) => exercise.chapter === item.id)
          .map((exercise) => guideText(exercise.title, language))
          .join(" ")
      )
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  function choose(id: string) {
    setSelected(id)
    onNavigate("user-guide", id)
  }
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
          <label className="block text-sm font-semibold mb-2">
            {ru
              ? "Поиск по главам и упражнениям"
              : "Find chapters and exercises"}
            <input
              className="mt-2 w-full rounded-lg border border-line bg-panel p-2"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ru ? "Например: Kafka, SQL" : "e.g. Kafka, SQL"}
            />
          </label>
          <p className="text-xs text-muted mb-2">
            {guideSections.length} {ru ? "глав" : "chapters"} ·{" "}
            {exercises.length}{" "}
            {ru ? "практических сценариев" : "practice exercises"}
          </p>
          <nav aria-label={tr("Guide chapters")} className="grid gap-1">
            {found.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={selected === item.id ? "step" : undefined}
                onClick={() => choose(item.id)}
                className={
                  "rounded-lg p-2 text-left text-sm " +
                  (selected === item.id
                    ? "bg-accent/20 font-semibold"
                    : "hover:bg-canvas")
                }
              >
                {guideSections.indexOf(item) + 1}.{" "}
                {guideText(item.title, language)}
              </button>
            ))}
          </nav>
          {!found.length && (
            <p className="text-sm text-muted">
              {ru ? "Ничего не найдено" : "No matching chapters"}
            </p>
          )}
        </Card>
        <Card className="min-w-0 space-y-4 p-5">
          <h2 className="font-display text-xl font-semibold">
            {guideText(section.title, language)}
          </h2>
          <h3 className="font-semibold text-sm text-muted">
            {ru ? "Краткий обзор" : "Quick overview"}
          </h3>
          <ol className="space-y-4 pl-5 list-decimal">
            {section.steps.map((step, index) => (
              <li key={index} className="break-words text-sm leading-6">
                {guideText(step, language)}
              </li>
            ))}
          </ol>
          <h3 className="font-display text-xl font-semibold">
            {ru ? "Подробная практика" : "Detailed practice"}
          </h3>
          <p className="text-sm text-muted">
            {ru
              ? "Ожидания приводятся по контракту обычного учебного сценария. Заполняй фактические результаты самостоятельно; скрытые ответы не приводятся."
              : "Expected results are based on ordinary public contracts. Record actual outcomes yourself; hidden answers are not included."}
          </p>
          <div className="grid gap-4">
            {exercises
              .filter((exercise) => exercise.chapter === section.id)
              .map((exercise) => (
                <HandbookExercise
                  key={exercise.id}
                  exercise={exercise}
                  language={language}
                />
              ))}
          </div>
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
                  choose(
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
                  choose(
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
