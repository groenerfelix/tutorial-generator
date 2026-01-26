const BASE_URL = import.meta.env.DEV ? "http://127.0.0.1:8000" : ""

export type Project = {
  project_id: string
  title: string
  timestamp: string
  tagline: string
  user: string
  status: "pending" | "failure" | "public" | "private"
}


export async function fetchProjects(): Promise<Project[]> {
  const res = await fetch(`${BASE_URL}/projects`)
  if (!res.ok) {
    throw new Error(`Failed to fetch projects: ${res.status}`)
  }
  const data = await res.json()
  return data as Project[]
}

export type GenerateResponse = {
  status: string
  project_id: string
}

export async function generateProject(topic: string, user_info: string = ""): Promise<{ ok: boolean; status: number; data: any }>{
  try {
    const res = await fetch(`${BASE_URL}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, user_info }),
    })

    const data = await res.json().catch(() => null)
    if (!res.ok) {
      return { ok: false, status: res.status, data }
    }
    return { ok: true, status: res.status, data }
  } catch (err) {
    return { ok: false, status: 0, data: { message: String(err) } }
  }
}

export async function fetchProject(project_id: string): Promise<{ ok: boolean; status: number; data: any }> {
  try {
    const res = await fetch(`${BASE_URL}/project/${encodeURIComponent(project_id)}`)
    // server returns HTML for the project page; use text()
    const data = await res.text().catch(() => null)
    if (!res.ok) {
      return { ok: false, status: res.status, data }
    }
    return { ok: true, status: res.status, data }
  } catch (err) {
    return { ok: false, status: 0, data: { message: String(err) } }
  }
}

export type Status = {
  todays_iterations: number
  todays_projects?: number
  projects_daily_limit?: number
  user: string
}

export async function fetchStatus(): Promise<Status> {
  const res = await fetch(`${BASE_URL}/status`)
  if (!res.ok) {
    throw new Error(`Failed to fetch status: ${res.status}`)
  }
  const data = await res.json()
  return data as Status
}


export async function increaseProjectsLimit(amount: number, adminPassword: string): Promise<{ ok: boolean; status: number; data: any }> {
  try {
    const res = await fetch(`${BASE_URL}/adjust_projects_limit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Password": adminPassword,
      },
      body: JSON.stringify({ amount }),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) return { ok: false, status: res.status, data }
    return { ok: true, status: res.status, data }
  } catch (err) {
    return { ok: false, status: 0, data: { message: String(err) } }
  }
}


export type ProjectDetails = {
  project_id: string
  title: string
  topic: string
  user_info: string
  timestamp: string
  tagline: string
  user: string
  url: string
  status: "pending" | "failure" | "public" | "private" | "fatal" | "unknown"
}

export async function fetchProjectDetails(project_id: string): Promise<ProjectDetails> {
  const res = await fetch(`${BASE_URL}/status/${encodeURIComponent(project_id)}`)
  console.log(res)
  if (!res.ok) {
    throw new Error(`Failed to fetch project details: ${res.status}`)
  }
  const data = await res.json()
  data.url = `${BASE_URL}/project/${encodeURIComponent(project_id)}`
  return data as ProjectDetails
}

// ─────────────────────────────────────────────────────────────────────────
// Admin / Dashboard
// ─────────────────────────────────────────────────────────────────────────

export type Iteration = {
  id: number
  project_id: string
  iteration_index: number
  step: string
  input_tokens: number | null
  output_tokens: number | null
  reasoning_tokens: number | null
  time_taken: number | null
  timestamp: string
}

export type ProjectSummary = {
  project_id: string
  title: string
  topic: string
  user_info: string
  timestamp: string
  tagline: string
  user: string
  status: "pending" | "failure" | "public" | "private" | "fatal" | "unknown"
  iterations: number
  total_tokens: number
  total_time: number
}

export type AgentStats = {
  agent: string
  count: number
  mean_tokens: number
  std_tokens: number
  mean_time: number
  std_time: number
}

export async function fetchAllIterations(): Promise<{ count: number; iterations: Iteration[] }> {
  const res = await fetch(`${BASE_URL}/iterations`)
  if (!res.ok) {
    throw new Error(`Failed to fetch iterations: ${res.status}`)
  }
  return res.json()
}

export async function fetchProjectsSummary(): Promise<ProjectSummary[]> {
  const res = await fetch(`${BASE_URL}/projects/summary`)
  if (!res.ok) {
    throw new Error(`Failed to fetch projects summary: ${res.status}`)
  }
  return res.json()
}

export async function fetchTokenStatsAll(): Promise<{ stats: AgentStats[] }> {
  const res = await fetch(`${BASE_URL}/token_stats_all`)
  if (!res.ok) {
    throw new Error(`Failed to fetch token stats: ${res.status}`)
  }
  return res.json()
}

export async function fetchProjectIterations(project_id: string): Promise<{ project_id: string; iterations: Iteration[] }> {
  const res = await fetch(`${BASE_URL}/project/${encodeURIComponent(project_id)}/iterations`)
  if (!res.ok) {
    throw new Error(`Failed to fetch project iterations: ${res.status}`)
  }
  return res.json()
}

export type DeleteResult = {
  ok: boolean
  status: number
  message: string
  project_id?: string
}

export async function deleteProject(project_id: string, password: string): Promise<DeleteResult> {
  try {
    const res = await fetch(`${BASE_URL}/project/${encodeURIComponent(project_id)}`, {
      method: "DELETE",
      headers: {
        "X-Delete-Password": password,
      },
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        message: data?.detail || `Failed to delete project: ${res.status}`,
      }
    }
    return {
      ok: true,
      status: res.status,
      message: "Project deleted successfully",
      project_id: data?.project_id,
    }
  } catch (err) {
    return {
      ok: false,
      status: 0,
      message: String(err),
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Tracking
// ─────────────────────────────────────────────────────────────────────────

export type Step = {
  name: string
  description: string
  expected_duration_seconds: number
  started_at: string | null
  ended_at: string | null
}

export type ProjectTracking = {
  project_id: string
  steps: Step[]
  current_step_index: number
  iteration: number
  aborted: boolean
}

export type TrackingEvent = {
  event: "connected" | "created" | "step_started" | "step_completed" | "steps_added" | "finished" | "aborted"
  message: string
  project: ProjectTracking | null
  now: string  // Server timestamp for time sync
}

export function subscribeToTracking(
  project_id: string,
  onEvent: (event: TrackingEvent) => void,
  onError?: (error: Event) => void
): () => void {
  const url = `${BASE_URL}/tracking/${encodeURIComponent(project_id)}`
  const eventSource = new EventSource(url)

  eventSource.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data) as TrackingEvent
      onEvent(data)
      // Auto-close on finished or aborted
      if (data.event === "finished" || data.event === "aborted") {
        eventSource.close()
      }
    } catch (err) {
      console.error("Failed to parse tracking event:", err)
    }
  }

  eventSource.onerror = (e) => {
    if (onError) onError(e)
    eventSource.close()
  }

  // Return unsubscribe function
  return () => eventSource.close()
}
