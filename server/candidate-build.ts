import { LabError } from "./lab-service.ts"
import {
  candidateRevisions,
  initialRevision,
  type CandidateRevision,
} from "../shared/candidate-revisions.ts"

export function candidateRevision(value: string | null): CandidateRevision {
  if (value === null) return initialRevision
  if (!candidateRevisions.includes(value as CandidateRevision))
    throw new LabError(400, "INVALID_CANDIDATE_REVISION")
  return value as CandidateRevision
}
export const candidateEntity = (revision: CandidateRevision) =>
  revision === "candidate-v1" ? "blind_candidate_v1" : "blind_candidate_v2"
