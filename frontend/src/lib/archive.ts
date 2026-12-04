import type { Project, ProjectDetails } from "@/lib/api"

const API_BASE = import.meta.env.DEV ? "http://127.0.0.1:8000" : ""

/** True when this build was produced for static hosting (GitHub Pages). */
export const ARCHIVE_MODE_FORCED = import.meta.env.VITE_ARCHIVE_MODE === "true"

/**
 * Probe the backend `/status` endpoint and require a real JSON payload.
 * SPA hosts often return index.html with 200 for unknown paths, so content-type
 * and shape checks are required.
 *
 * Returns:
 *   true when a live backend is available
 */
export async function probeBackend(): Promise<boolean> {
  try {
    const res = await fetch(
      `${API_BASE}/status`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(3000),
      }
    )
    if (!res.ok) return false
    const contentType = res.headers.get("content-type") || ""
    if (!contentType.includes("application/json")) return false
    const data = await res.json()
    return typeof data === "object" && data !== null && "user" in data
  } catch {
    return false
  }
}

/**
 * Load curated example projects from the static `examples.json` asset.
 *
 * Returns:
 *   Project list suitable for landing and catalog cards
 */
export async function fetchExamples(): Promise<Project[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}examples.json`)
  if (!res.ok) {
    throw new Error(`Failed to fetch examples: ${res.status}`)
  }
  return (await res.json()) as Project[]
}

/**
 * Build the static URL for an example tutorial HTML file.
 *
 * Args:
 *   projectId: Example project id (filename without .html)
 *
 * Returns:
 *   Absolute-from-site-root URL to the example HTML
 */
export function exampleHtmlUrl(projectId: string): string {
  return `${import.meta.env.BASE_URL}examples/${encodeURIComponent(projectId)}.html`
}

/**
 * Resolve a tutorial from the static examples manifest.
 *
 * Args:
 *   projectId: Example project id
 *
 * Returns:
 *   ProjectDetails for the tutorial iframe, or null if missing
 */
export async function fetchExampleDetails(projectId: string): Promise<ProjectDetails | null> {
  const examples = await fetchExamples()
  const match = examples.find((p) => p.project_id === projectId)
  if (!match) return null
  return {
    project_id: match.project_id,
    title: match.title,
    topic: match.title,
    user_info: "",
    timestamp: match.timestamp,
    tagline: match.tagline,
    user: match.user,
    url: exampleHtmlUrl(match.project_id),
    status: match.status,
  }
}
