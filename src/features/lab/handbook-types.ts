import type { PageId } from "../../components/AppShell"

export type Bilingual = readonly [string, string]
export type Exercise = {
  id: string
  chapter: string
  pages: PageId[]
  title: Bilingual
  preparation: Bilingual
  actions: Bilingual[]
  expected: Bilingual
  evidence: Bilingual
  cleanup?: Bilingual
  snippet?: {
    label: Bilingual
    language: string
    code: string
    codeRu?: string
  }
}
