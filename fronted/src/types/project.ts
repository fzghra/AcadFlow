export type ProjectInput = {
  title: string
  project_type: string
  description: string
  objectives: string
  start_date: string
  end_date: string
}

export type Project = {
  id: number
  owner_id: number
  title: string
  project_type: string
  description: string | null
  objectives: string | null
  start_date: string | null
  end_date: string | null
  created_at: string
}

export type ProjectMember = {
  user_id: number
  full_name: string
  email: string
  role: string
  joined_at: string
}

export type ProjectDetail = Project & {
  members: ProjectMember[]
}
export type InvitationRole = 'researcher' | 'viewer'

export type Invitation = {
  id: number
  project_id: number
  project_title: string
  inviter_id: number
  invitee_email: string
  role: string
  status: string
  created_at: string
}

export type InvitationResult =
  | { message: string; status: 'accepted'; project_id: number }
  | { message: string; status: 'rejected' }
