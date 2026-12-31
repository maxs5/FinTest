import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"
import { ruUi } from "./ru-ui"
import { ruPractice } from "./ru-practice"

export type Language = "en" | "ru"
const storageKey = "fintest.language"
const russian = { ...ruUi, ...ruPractice }
export function translate(language: Language, text: string): string {
  if (language === "en" || !text.trim()) return text
  const key = text.trim()
  const translated = russian[key]
  return typeof translated === "string" ? text.replace(key, translated) : text
}
type LanguageValue = {
  language: Language
  setLanguage: (value: Language) => void
  t: (text: string) => string
}
export const LanguageContext = createContext<LanguageValue>({
  language: "en",
  setLanguage: () => {},
  t: (text) => text,
})
function initialLanguage(): Language {
  try {
    return localStorage.getItem(storageKey) === "ru" ? "ru" : "en"
  } catch {
    return "en"
  }
}
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(initialLanguage)
  useEffect(() => {
    document.documentElement.lang = language
    try {
      localStorage.setItem(storageKey, language)
    } catch {
      /* Language still works in this session. */
    }
  }, [language])
  return (
    <LanguageContext.Provider
      value={{ language, setLanguage, t: (text) => translate(language, text) }}
    >
      {children}
    </LanguageContext.Provider>
  )
}
export const useTranslation = () => useContext(LanguageContext).t
export function LanguageSwitch() {
  const { language, setLanguage } = useContext(LanguageContext)
  return (
    <div
      role="group"
      aria-label="Language / Язык"
      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-line bg-panel p-0.5 text-xs font-bold"
    >
      <span className="hidden px-2 text-muted sm:inline">
        {language === "ru" ? "Язык" : "Language"}
      </span>
      {(["en", "ru"] as const).map((value) => (
        <button
          key={value}
          type="button"
          aria-label={value === "en" ? "English" : "Русский"}
          aria-pressed={language === value}
          onClick={() => setLanguage(value)}
          className={
            "rounded-md px-2 py-1.5 transition " +
            (language === value
              ? "bg-sidebar text-white"
              : "text-muted hover:bg-white")
          }
        >
          {value.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
