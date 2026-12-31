import { z } from "zod"
import { candidateRevisions } from "./candidate-revisions.ts"
import { operators } from "./custom-automation.ts"

// Discovery schema shared by local and remote MCP. The canonical validator still
// runs inside the service, including property paths, total assertions and limits.
const scalar = z.union([
  z.string().max(160),
  z.number().finite(),
  z.boolean(),
  z.null(),
])
const assertion = z
  .object({
    path: z.string().min(1).max(120),
    operator: z.enum(operators),
    expected: scalar,
  })
  .strict()
export const automationPlanMcpSchema = z
  .object({
    schemaVersion: z.literal(1),
    name: z.string().min(1).max(80),
    revision: z.enum(candidateRevisions),
    steps: z
      .array(
        z
          .object({
            input: z.record(z.string(), scalar),
            assertions: z.array(assertion).min(1).max(5),
          })
          .strict(),
      )
      .min(1)
      .max(8),
  })
  .strict()
