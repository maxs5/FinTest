export const candidateRevisions = ["candidate-v1", "candidate-v2"] as const
export type CandidateRevision = typeof candidateRevisions[number]
export const initialRevision: CandidateRevision = "candidate-v1"
