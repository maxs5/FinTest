import { z } from "zod"

export const designTechniques = [
  "boundary",
  "equivalence",
  "decision",
  "state",
  "pairwise",
] as const
export type DesignTechnique = typeof designTechniques[number]
const label = z.string().trim().min(1).max(60)
const labels = (min: number, max: number) => z.array(label).min(min).max(max)
const numeric = {
  field: label,
  lower: z.string().max(20),
  upper: z.string().max(20),
  precision: z.union([z.literal(0), z.literal(2)]),
}
export const designSpecSchema = z.union([
  z.object({ technique: z.literal("boundary"), ...numeric }).strict(),
  z.object({ technique: z.literal("equivalence"), ...numeric }).strict(),
  z
    .object({ technique: z.literal("decision"), conditions: labels(2, 4) })
    .strict(),
  z
    .object({
      technique: z.literal("state"),
      states: labels(2, 5),
      events: labels(1, 5),
    })
    .strict(),
  z
    .object({
      technique: z.literal("pairwise"),
      factors: z
        .array(z.object({ name: label, values: labels(2, 4) }).strict())
        .min(2)
        .max(4),
    })
    .strict(),
])
export type DesignSpec = z.infer<typeof designSpecSchema>
export type DesignCell = {
  field: string
  value: string
}
export type DesignRow = {
  id: number
  cells: DesignCell[]
  classification?: "below" | "inside" | "above"
}
export type Worksheet = {
  schemaVersion: 1
  spec: DesignSpec
  rows: DesignRow[]
  coverage?: {
    coveredPairs: number
    totalPairs: number
    exhaustiveCombinations: number
  }
}
export class DesignError extends Error {}
function unique(values: string[]) {
  if (new Set(values.map((v) => v.toLowerCase())).size !== values.length)
    throw new DesignError("DESIGN_DUPLICATE_LABEL")
}
function units(raw: string, precision: 0 | 2) {
  const match = raw.trim().match(/^(-?)(0|[1-9]\d{0,6})(?:\.(\d{1,2}))?$/)
  if (!match || (precision === 0 && match[3]))
    throw new DesignError("DESIGN_INVALID_NUMBER")
  const n =
    Number(match[2]) * 10 ** precision +
    (precision === 2 ? Number((match[3] ?? "").padEnd(2, "0")) : 0)
  return match[1] === "-" ? -n : n
}
function display(n: number, precision: 0 | 2) {
  if (!precision) return String(n)
  const absolute = Math.abs(n)
  return (
    (n < 0 ? "-" : "") +
    Math.floor(absolute / 100) +
    "." +
    String(absolute % 100).padStart(2, "0")
  )
}
function product(sizes: number[]): number[][] {
  return sizes.reduce<number[][]>(
    (rows, n) =>
      rows.flatMap((row) =>
        Array.from({ length: n }, (_, index) => [...row, index]),
      ),
    [[]],
  )
}
function pairs(row: number[]) {
  const keys: string[] = []
  for (let i = 0; i < row.length; i++)
    for (let j = i + 1; j < row.length; j++)
      keys.push(i + ":" + row[i] + "|" + j + ":" + row[j])
  return keys
}
// Deterministic greedy set cover over a bounded Cartesian product. This is pairwise
// coverage, not minimality, full combination coverage, or a defect oracle.
function selectPairwise(combinations: number[][]) {
  const uncovered = new Set(combinations.flatMap(pairs)),
    totalPairs = uncovered.size
  const remaining = combinations.map((row) => ({ row, keys: pairs(row) })),
    selected: number[][] = []
  while (uncovered.size) {
    let best = -1,
      score = 0
    for (let i = 0; i < remaining.length; i++) {
      const count = remaining[i].keys.filter((k) => uncovered.has(k)).length
      if (count > score) {
        best = i
        score = count
      }
    }
    if (best < 0) throw new DesignError("DESIGN_PAIRWISE_UNCOVERED")
    const [chosen] = remaining.splice(best, 1)
    selected.push(chosen.row)
    for (const key of chosen.keys) uncovered.delete(key)
  }
  return { selected, totalPairs }
}
export function generateTestDesign(raw: unknown): Worksheet {
  const parsed = designSpecSchema.safeParse(raw)
  if (!parsed.success) throw new DesignError("DESIGN_INVALID_INPUT")
  const spec = parsed.data
  const base = { schemaVersion: 1 as const, spec }
  if (spec.technique === "boundary" || spec.technique === "equivalence") {
    const min = units(spec.lower, spec.precision),
      max = units(spec.upper, spec.precision)
    if (min > max) throw new DesignError("DESIGN_RANGE_REVERSED")
    const values =
      spec.technique === "boundary"
        ? [min - 1, min, min + 1, max - 1, max, max + 1]
        : [min - 1, Math.floor((min + max) / 2), max + 1]
    return {
      ...base,
      rows: [...new Set(values)]
        .sort((a, b) => a - b)
        .map((v, i) => ({
          id: i + 1,
          cells: [{ field: spec.field, value: display(v, spec.precision) }],
          classification: v < min ? "below" : v > max ? "above" : "inside",
        })),
    }
  }
  if (spec.technique === "decision") {
    unique(spec.conditions)
    return {
      ...base,
      rows: product(spec.conditions.map(() => 2)).map((row, i) => ({
        id: i + 1,
        cells: row.map((v, j) => ({
          field: spec.conditions[j],
          value: v === 1 ? "true" : "false",
        })),
      })),
    }
  }
  if (spec.technique === "state") {
    unique(spec.states)
    unique(spec.events)
    return {
      ...base,
      rows: product([spec.states.length, spec.events.length]).map(
        ([state, event], i) => ({
          id: i + 1,
          cells: [
            { field: "state", value: spec.states[state] },
            { field: "event", value: spec.events[event] },
          ],
        }),
      ),
    }
  }
  unique(spec.factors.map((f) => f.name))
  for (const factor of spec.factors) unique(factor.values)
  const combinations = product(spec.factors.map((f) => f.values.length))
  const { selected, totalPairs } = selectPairwise(combinations)
  const coveredPairs = new Set(selected.flatMap(pairs)).size
  return {
    ...base,
    coverage: {
      coveredPairs,
      totalPairs,
      exhaustiveCombinations: combinations.length,
    },
    rows: selected.map((row, i) => ({
      id: i + 1,
      cells: row.map((v, j) => ({
        field: spec.factors[j].name,
        value: spec.factors[j].values[v],
      })),
    })),
  }
}
