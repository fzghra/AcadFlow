export type Meeting = {
  id: number
  project_id: number
  created_by: number
  creator_name: string
  title: string
  agenda: string | null
  scheduled_at: string
  location_or_link: string | null
  notes: string | null
  created_at: string
}

export type MeetingInput = {
  title: string
  agenda: string | null
  scheduled_at: string
  location_or_link: string | null
  notes: string | null
}

export type MeetingDraft = {
  title: string
  agenda: string
  scheduled_at: string
  location_or_link: string
  notes: string
}

export type MeetingParticipant = {
  id: number
  meeting_id: number
  user_id: number
  full_name: string
  response: 'pending' | 'accepted' | 'declined'
  created_at: string
  responded_at: string | null
}

export type MeetingDecision = {
  id: number
  meeting_id: number
  project_id: number
  meeting_title: string
  content: string
  created_by: number
  created_at: string
  task: {
    id: number
    project_id: number
    title: string
    status: string
    assignee_id: number | null
    assignee_name: string | null
    due_date: string | null
  } | null
}

export type DecisionTaskInput = {
  title: string
  expected_output: string
  assignee_id: number
  due_date: string
  priority: 'low' | 'medium' | 'high' | 'critical'
}
