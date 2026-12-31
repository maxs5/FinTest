# Test design lab

Open Test design lab in the QA menu. Read your chosen requirement (your own or the public release candidate contract) first. Enter conditions and bounds derived from that requirement; the worksheet does **not** read the bank or reveal seeded defects.

| Technique | Inputs and output |
|---|---|
| Boundary value analysis | Inclusive ordered numeric range, step 1 or 0.01. The two limits and immediate neighbors, deduplicated. Numeric class labels describe only the supplied interval. |
| Equivalence partitioning | One representative below, inside and above the inclusive numeric range. Other invalid formats, nulls, nonnumeric classes and domain constraints must be designed separately. |
| Decision tables | 2–4 distinct independent Boolean conditions. Every truth combination; you determine feasible rows and expected action. |
| State transition testing | 2–5 distinct states and 1–5 events; all state/event pairs, then specify whether the transition is accepted and its next state. Not a state graph or automatic oracle. |
| Pairwise | 2–4 parameters with 2–4 distinct values each. Deterministic greedy set cover over a bounded Cartesian product (max 256 combinations). Verify every two-parameter value pair is present. It is not necessarily minimal, exhaustive or constraint-aware. |

The generated rows are inputs, not executed tests, and never receive invented pass/fail labels. Numeric calculation uses bounded integer units (whole numbers or exact cents, not floating arithmetic on currency). Download worksheet JSON or choose a row to create an individual case. The form uses the existing requirement and case API with own-user scope and attaches the data to the actual steps. Enter a title, real steps and expected result; postconditions are optional for read-only checks, and should describe restoration or disposable fixture for state-changing tests. The worksheet itself is temporary until exported or a case is saved. Saving a case does not create a run or test result.

MCP local/remote exposes the same pure `qa_design_generate` tool; remote requires the normal authenticated read scope. Example:
```json
{
  "spec": {
    "technique": "boundary",
    "field": "quantity",
    "lower": "1",
    "upper": "5",
    "precision": 0
  }
}
```
Use explicit user-supplied conditions, write cases through the existing scoped `qa_create_case` tool, and execute separately. No model/API billing, hidden defect oracle, new database tables, or learner data exposure.
