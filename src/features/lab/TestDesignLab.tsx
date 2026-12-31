import { useState } from "react"
import {
  Badge,
  Button,
  Card,
  inputClass,
  PageHeader,
} from "../../components/ui"
import { useTranslation } from "../../i18n/Language"
import {
  designTechniques,
  generateTestDesign,
  type DesignTechnique,
  type Worksheet,
  type DesignRow,
} from "../../../shared/test-design"
import { DesignCaseForm } from "./DesignCaseForm"
import { downloadJson } from "./download-json"

const techniqueLabels: Record<DesignTechnique, string> = {
  boundary: "Boundary value analysis",
  equivalence: "Equivalence partitioning",
  decision: "Decision table",
  state: "State transition testing",
  pairwise: "Pairwise testing",
}
const list = (text: string) => text.split(",").map((v) => v.trim())
function factors(text: string) {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const [name, values, ...rest] = line.split(":")
      if (!values || rest.length) throw Error("DESIGN_INVALID_INPUT")
      return { name: name.trim(), values: list(values) }
    })
}
export function TestDesignLab() {
  const tr = useTranslation()
  const [technique, setTechnique] = useState<DesignTechnique>("boundary")
  const [field, setField] = useState("")
  const [lower, setLower] = useState("")
  const [upper, setUpper] = useState("")
  const [precision, setPrecision] = useState<0 | 2>(2)
  const [conditions, setConditions] = useState("")
  const [states, setStates] = useState("")
  const [events, setEvents] = useState("")
  const [factorText, setFactorText] = useState("")
  const [worksheet, setWorksheet] = useState<Worksheet | null>(null)
  const [row, setRow] = useState<DesignRow | null>(null)
  const [error, setError] = useState("")
  function reset() {
    setWorksheet(null)
    setRow(null)
    setError("")
  }
  function generate() {
    setError("")
    setRow(null)
    setWorksheet(null)
    try {
      const spec =
        technique === "boundary" || technique === "equivalence"
          ? { technique, field, lower, upper, precision }
          : technique === "decision"
            ? { technique, conditions: list(conditions) }
            : technique === "state"
              ? { technique, states: list(states), events: list(events) }
              : { technique, factors: factors(factorText) }
      setWorksheet(generateTestDesign(spec))
    } catch (e) {
      setError(e instanceof Error ? e.message : "DESIGN_INVALID_INPUT")
    }
  }
  function fieldInput(
    label: string,
    value: string,
    update: (v: string) => void,
    placeholder?: string,
  ) {
    return (
      <label className="block text-sm">
        {tr(label)}
        <input
          aria-label={tr(label)}
          value={value}
          className={inputClass + " mt-1"}
          maxLength={400}
          placeholder={placeholder}
          onChange={(e) => {
            update(e.target.value)
            reset()
          }}
        />
      </label>
    )
  }
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tr("Hands-on QA")}
        title={tr("Test design lab")}
        description={tr(
          "Turn your own requirement into test data. The generator does not inspect the bank, diagnose bugs or supply expected results.",
        )}
      />
      <Card className="p-4 space-y-3">
        <label className="block text-sm">
          {tr("Test design technique")}
          <select
            className={inputClass + " mt-1"}
            aria-label={tr("Test design technique")}
            value={technique}
            onChange={(e) => {
              setTechnique(e.target.value as DesignTechnique)
              reset()
            }}
          >
            {designTechniques.map((t) => (
              <option value={t} key={t}>
                {tr(techniqueLabels[t])}
              </option>
            ))}
          </select>
        </label>
        {(technique === "boundary" || technique === "equivalence") && (
          <>
            <p className="text-sm text-muted">
              {tr(
                technique === "boundary"
                  ? "Use an inclusive numeric range. Check both limits and their adjacent discrete values. Duplicates are removed."
                  : "Use a representative of each numeric partition: below, within and above an inclusive range. Other formats and classes need separate tests.",
              )}
            </p>
            {fieldInput("Input field", field, setField)}
            <div className="grid gap-3 sm:grid-cols-2">
              {fieldInput("Lower inclusive bound", lower, setLower)}
              {fieldInput("Upper inclusive bound", upper, setUpper)}
            </div>
            <label className="block text-sm">
              {tr("Input precision")}
              <select
                aria-label={tr("Input precision")}
                className={inputClass + " mt-1"}
                value={precision}
                onChange={(e) => {
                  setPrecision(Number(e.target.value) as 0 | 2)
                  reset()
                }}
              >
                <option value={0}>{tr("Whole numbers (step 1)")}</option>
                <option value={2}>{tr("Two decimals (step 0.01)")}</option>
              </select>
            </label>
          </>
        )}
        {technique === "decision" && (
          <>
            <p className="text-sm text-muted">
              {tr(
                "Provide two to four independent Boolean conditions. Every true/false combination is listed; you must determine the expected action and exclude impossible combinations yourself.",
              )}
            </p>
            {fieldInput(
              "Conditions separated by commas",
              conditions,
              setConditions,
              "A, B, C",
            )}
          </>
        )}
        {technique === "state" && (
          <>
            <p className="text-sm text-muted">
              {tr(
                "Provide states and events. The worksheet lists every state/event combination. Determine the next state or rejection from the requirement.",
              )}
            </p>
            {fieldInput(
              "States separated by commas",
              states,
              setStates,
              "A, B, C",
            )}
            {fieldInput(
              "Events separated by commas",
              events,
              setEvents,
              "X, Y",
            )}
          </>
        )}
        {technique === "pairwise" && (
          <>
            <p className="text-sm text-muted">
              {tr(
                "Enter two to four parameters, each with two to four values. Use one line per parameter. Pairwise covers every pair of values across parameters, not all combinations; constraints are not applied.",
              )}
            </p>
            <label className="block text-sm">
              {tr("Factors and values")}
              <textarea
                aria-label={tr("Factors and values")}
                className={inputClass + " mt-1 min-h-32 font-mono"}
                placeholder={"A: 1, 2\nB: X, Y\nC: red, blue"}
                value={factorText}
                maxLength={1500}
                onChange={(e) => {
                  setFactorText(e.target.value)
                  reset()
                }}
              />
            </label>
          </>
        )}
        <Button onClick={generate}>{tr("Generate test data")}</Button>
        {error && (
          <p role="alert" className="text-danger text-sm">
            {tr(error)}
          </p>
        )}
      </Card>
      {worksheet && (
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2 className="font-semibold">{tr("Design worksheet")}</h2>
            <Badge>
              {tr("Generated rows:")} {worksheet.rows.length}
            </Badge>
            <Button
              variant="secondary"
              onClick={() =>
                downloadJson(worksheet, "fintest-test-design.json")
              }
            >
              {tr("Download worksheet")}
            </Button>
          </div>
          {worksheet.coverage && (
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge>
                {tr("Covered pairs:")} {worksheet.coverage.coveredPairs}/
                {worksheet.coverage.totalPairs}
              </Badge>
              <Badge>
                {tr("Full combinations:")}{" "}
                {worksheet.coverage.exhaustiveCombinations}
              </Badge>
            </div>
          )}
          <p className="text-sm text-muted">
            {tr(
              "These are data combinations, not executed tests. Choose a row to create a real test case with your own steps and expected result.",
            )}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left">
                  <th className="p-2">#</th>
                  {worksheet.rows[0].cells.map((c) => (
                    <th className="p-2 break-words" key={c.field}>
                      {worksheet.spec.technique === "state" &&
                      c.field === "state"
                        ? tr("State")
                        : worksheet.spec.technique === "state" &&
                            c.field === "event"
                          ? tr("Event")
                          : c.field}
                    </th>
                  ))}
                  {worksheet.rows[0].classification && (
                    <th className="p-2">{tr("Numeric partition")}</th>
                  )}
                  <th className="p-2">{tr("Test case")}</th>
                </tr>
              </thead>
              <tbody>
                {worksheet.rows.map((r) => (
                  <tr key={r.id} className="border-b border-line">
                    <td className="p-2">{r.id}</td>
                    {r.cells.map((c) => (
                      <td key={c.field} className="p-2 break-words">
                        {c.value}
                      </td>
                    ))}
                    {r.classification && (
                      <td className="p-2">
                        {tr(
                          r.classification === "below"
                            ? "Below range"
                            : r.classification === "above"
                              ? "Above range"
                              : "Within range",
                        )}
                      </td>
                    )}
                    <td className="p-2">
                      <Button variant="secondary" onClick={() => setRow(r)}>
                        {tr("Use row")} {r.id}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {worksheet && row && (
        <DesignCaseForm
          key={row.id}
          row={row}
          technique={techniqueLabels[worksheet.spec.technique]}
        />
      )}
    </div>
  )
}
