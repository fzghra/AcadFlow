export const reviewDecisions = ['approved', 'revision_requested'] as const
export type ReviewDecision = typeof reviewDecisions[number]

export type Review = {
  id: number
  submission_id: number
  reviewer_id: number
  reviewer_name: string
  decision: ReviewDecision
  score: number | null
  feedback: string | null
  created_at: string
}

export type Submission = {
  id: number
  task_id: number
  submitted_by: number
  submitter_name: string
  version: number
  content_url: string | null
  notes: string | null
  file_name: string | null
  download_url: string | null
  status: string
  created_at: string
  reviews: Review[]
}

export type SubmissionInput = { content_url: string | null; notes: string | null }
export type ReviewInput = { decision: ReviewDecision; score: number | null; feedback: string | null }
