import { useEffect, useState, useMemo } from "react"
import { Link } from "react-router-dom"
import { X } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { DeletePopover } from "@/components/delete-popover"
import {
  fetchProjectsSummary,
  fetchAllIterations,
  type ProjectSummary,
  type Iteration,
} from "@/lib/api"

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(1)}s`
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}m ${secs.toFixed(0)}s`
}

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return n.toFixed(0)
}

function calcStdDev(values: number[]): number {
  if (values.length === 0) return 0
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  const squaredDiffs = values.map(v => (v - mean) ** 2)
  return Math.sqrt(squaredDiffs.reduce((a, b) => a + b, 0) / values.length)
}

function StatusBadge({ status }: { status: string }) {
  const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    public: "default",
    private: "secondary",
    pending: "outline",
    failure: "destructive",
    fatal: "destructive",
  }
  return (
    <Badge variant={variants[status] || "outline"}>
      {status}
    </Badge>
  )
}

function StatsCard({ title, value, subtitle }: { title: string; value: string | number; subtitle?: string }) {
  return (
    <article className="space-y-2 rounded-lg border border-border bg-card p-6 shadow-xs">
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className="text-3xl font-semibold tracking-tight">{value}</p>
      {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
    </article>
  )
}

function BarChart({ 
  data, 
  labelKey, 
  valueKey, 
  title,
  sortBy,
  onSortChange,
  stacked,
  inputKey,
  outputKey,
}: { 
  data: any[]
  labelKey: string
  valueKey: string
  title: string
  sortBy?: "name" | "value"
  onSortChange?: (sort: "name" | "value") => void
  stacked?: boolean
  inputKey?: string
  outputKey?: string
}) {
  const maxValue = stacked && inputKey && outputKey
    ? Math.max(...data.map(d => (d[inputKey] || 0) + (d[outputKey] || 0)), 1)
    : Math.max(...data.map(d => d[valueKey] || 0), 1)
  
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
          {stacked && (
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-primary/70"></span> Input</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-yellow-500/70"></span> Output</span>
            </div>
          )}
        </div>
        {onSortChange && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Sort by:</span>
            <div className="inline-flex rounded-md border border-border overflow-hidden">
              <button
                onClick={() => onSortChange("name")}
                className={`px-3 py-1 text-sm transition-colors ${sortBy === "name" ? "bg-background text-muted-foreground" : "hover:bg-muted cursor-pointer"}`}
              >
                Name
              </button>
              <button
                onClick={() => onSortChange("value")}
                className={`px-3 py-1 text-sm transition-colors ${sortBy === "value" ? "bg-background text-muted-foreground" : "hover:bg-muted cursor-pointer"}`}
              >
                Value
              </button>
            </div>
          </div>
        )}
      </div>
      <table className="w-full border-separate border-spacing-y-2">
        <tbody>
          {data.map((item, i) => {
            const inputVal = stacked && inputKey ? (item[inputKey] || 0) : 0
            const outputVal = stacked && outputKey ? (item[outputKey] || 0) : 0
            const totalVal = stacked ? inputVal + outputVal : (item[valueKey] || 0)
            const inputPct = (inputVal / maxValue) * 100
            const outputPct = (outputVal / maxValue) * 100
            const totalPct = (totalVal / maxValue) * 100
            
            return (
              <tr key={i}>
                <td className="text-sm text-muted-foreground whitespace-nowrap pr-3">{item[labelKey]}</td>
                <td className="w-full">
                  <div className="h-6 bg-muted rounded overflow-hidden flex">
                    {stacked && inputKey && outputKey ? (
                      <>
                        <div
                          className="h-full bg-primary/70 transition-all"
                          style={{ width: `${inputPct}%` }}
                        />
                        <div
                          className="h-full bg-yellow-500/70 transition-all"
                          style={{ width: `${outputPct}%` }}
                        />
                      </>
                    ) : (
                      <div
                        className="h-full bg-primary/70 rounded transition-all"
                        style={{ width: `${totalPct}%` }}
                      />
                    )}
                  </div>
                </td>
                <td className="w-16 text-sm text-right tabular-nums pl-3">{formatNumber(totalVal)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function DashboardPage() {
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [iterations, setIterations] = useState<Iteration[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // Step chart controls
  const [stepMetric, setStepMetric] = useState<"tokens" | "time">("tokens")
  const [stepSort, setStepSort] = useState<"name" | "value">("value")
  
  // Delete popover state
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null)

  useEffect(() => {
    async function loadData() {
      try {
        const [projectsData, iterationsData] = await Promise.all([
          fetchProjectsSummary(),
          fetchAllIterations(),
        ])
        setProjects(projectsData)
        setIterations(iterationsData.iterations)
      } catch (err) {
        setError(String(err))
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [])

  // Calculate stats from iterations
  const last24hIterations = useMemo(() => {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    return iterations.filter(it => it.timestamp >= cutoff)
  }, [iterations])

  const totalTokens = useMemo(() => {
    return iterations.reduce((sum, it) => {
      return sum + (it.input_tokens || 0) + (it.output_tokens || 0) + (it.reasoning_tokens || 0)
    }, 0)
  }, [iterations])

  const totalTime = useMemo(() => {
    return iterations.reduce((sum, it) => sum + (it.time_taken || 0), 0)
  }, [iterations])

  // Group iterations by step for chart
  const stepStats = useMemo(() => {
    const groups: Record<string, { count: number; inputTokens: number; outputTokens: number; time: number }> = {}
    for (const it of iterations) {
      const step = it.step || "unknown"
      if (!groups[step]) groups[step] = { count: 0, inputTokens: 0, outputTokens: 0, time: 0 }
      groups[step].count++
      groups[step].inputTokens += (it.input_tokens || 0)
      groups[step].outputTokens += (it.output_tokens || 0) + (it.reasoning_tokens || 0)
      groups[step].time += it.time_taken || 0
    }
    const result = Object.entries(groups)
      .map(([step, data]) => ({
        step,
        count: data.count,
        mean_input_tokens: data.count > 0 ? data.inputTokens / data.count : 0,
        mean_output_tokens: data.count > 0 ? data.outputTokens / data.count : 0,
        mean_tokens: data.count > 0 ? (data.inputTokens + data.outputTokens) / data.count : 0,
        mean_time: data.count > 0 ? data.time / data.count : 0,
        total_tokens: data.inputTokens + data.outputTokens,
        total_time: data.time,
      }))
    
    // Sort based on stepSort
    if (stepSort === "name") {
      result.sort((a, b) => a.step.localeCompare(b.step))
    } else {
      // Sort by current metric value
      result.sort((a, b) => stepMetric === "time" ? b.mean_time - a.mean_time : b.mean_tokens - a.mean_tokens)
    }
    return result
  }, [iterations, stepSort, stepMetric])

  // Compute detailed agent stats separating critics
  const detailedAgentStats = useMemo(() => {
    const groups: Record<string, { inputTokens: number[]; outputTokens: number[]; times: number[] }> = {}
    
    function inferAgent(step: string): string {
      if (!step) return "other"
      const s = step.toLowerCase()
      if (s.includes("visual") && s.includes("critic")) return "visual_critic"
      if (s.includes("code") && s.includes("critic")) return "code_critic"
      if (s.includes("pedagogical") && s.includes("critic")) return "pedagogical_critic"
      if (s.includes("website") && s.includes("critic")) return "website_critic"
      if (s.includes("critic")) return "critic"
      if (s.includes("generator")) return "generator"
      if (s.includes("fixer") || s.includes("fix")) return "fixer"
      return s.split(/\s+/)[0] || "other"
    }
    
    for (const it of iterations) {
      const agent = inferAgent(it.step || "")
      if (!groups[agent]) groups[agent] = { inputTokens: [], outputTokens: [], times: [] }
      groups[agent].inputTokens.push(it.input_tokens || 0)
      groups[agent].outputTokens.push((it.output_tokens || 0) + (it.reasoning_tokens || 0))
      groups[agent].times.push(it.time_taken || 0)
    }
    
    return Object.entries(groups).map(([agent, data]) => {
      const count = data.inputTokens.length
      const mean_input = count > 0 ? data.inputTokens.reduce((a, b) => a + b, 0) / count : 0
      const mean_output = count > 0 ? data.outputTokens.reduce((a, b) => a + b, 0) / count : 0
      const mean_time = count > 0 ? data.times.reduce((a, b) => a + b, 0) / count : 0
      const totalTokens = data.inputTokens.map((inp, i) => inp + data.outputTokens[i])
      const std_tokens = calcStdDev(totalTokens)
      const std_time = calcStdDev(data.times)
      return { agent, count, mean_input, mean_output, mean_time, std_tokens, std_time }
    }).sort((a, b) => (b.mean_input + b.mean_output) - (a.mean_input + a.mean_output))
  }, [iterations])

  function handleDeleteClick(projectId: string, projectTitle: string) {
    setDeleteTarget({ id: projectId, title: projectTitle || projectId })
  }

  function handleDeleteClose() {
    setDeleteTarget(null)
  }

  function handleDeleted(projectId: string) {
    setProjects(prev => prev.filter(p => p.project_id !== projectId))
  }

  if (loading) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-6 py-16">
        <p className="text-muted-foreground">Loading dashboard...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-6 py-16">
        <p className="text-destructive">Error: {error}</p>
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-10 px-6 py-16">
      {/* Header */}
      <section className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Admin Dashboard</h1>
          <p className="text-muted-foreground">Check out the stats and insights behind the scenes</p>
        </div>
      </section>

      {/* Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatsCard title="Generation Steps" value={last24hIterations.length} subtitle={`in the past 24 hours`} />
        <StatsCard title="Total Steps" value={iterations.length} subtitle={`across all ${projects.length} projects`} />
        <StatsCard title="Total Tokens" value={formatNumber(totalTokens)} subtitle={`in ${formatDuration(totalTime)} generation time`} />
      </section>

      {/* Agent Stats */}
      <section className="grid gap-6">
        <div className="rounded-lg border border-border bg-card p-6 shadow-xs">
          <h2 className="mb-4 text-lg font-semibold">Agent Token Stats</h2>
          {detailedAgentStats.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="border-b text-left text-muted-foreground">
                  <tr>
                    <th className="pb-2 pr-4">Agent</th>
                    <th className="pb-2 pr-4 text-center">Count</th>
                    <th className="pb-2 pr-4 text-center">Mean Input</th>
                    <th className="pb-2 pr-4 text-center">Mean Output</th>
                    <th className="pb-2 pr-4 text-center">Tokens SD</th>
                    <th className="pb-2 pr-4 text-center">Mean Time</th>
                    <th className="pb-2 pr-4 text-center">Time SD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {detailedAgentStats.map(stat => (
                    <tr key={stat.agent}>
                      <td className="py-2 pr-4 font-medium">{stat.agent.replace(/_/g, " ")}</td>
                      <td className="py-2 pr-4 text-center tabular-nums">{stat.count}</td>
                      <td className="py-2 pr-4 text-center tabular-nums">{formatNumber(stat.mean_input)}</td>
                      <td className="py-2 pr-4 text-center tabular-nums">{formatNumber(stat.mean_output)}</td>
                      <td className="py-2 pr-4 text-center tabular-nums">±{formatNumber(stat.std_tokens)}</td>
                      <td className="py-2 pr-4 text-center tabular-nums">{formatDuration(stat.mean_time)}</td>
                      <td className="py-2 pr-4 text-center tabular-nums">±{formatDuration(stat.std_time)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground">No agent stats available.</p>
          )}
        </div>
      </section>

      {/* Step Stats */}
      <section className="rounded-lg border border-border bg-card p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">Stats by Step</h2>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Show:</span>
              <div className="inline-flex rounded-md border border-border overflow-hidden">
                <button
                  onClick={() => setStepMetric("tokens")}
                  className={`px-3 py-1 text-sm transition-colors ${stepMetric === "tokens" ? "bg-background text-muted-foreground" : "hover:bg-muted cursor-pointer"}`}
                >
                  Tokens
                </button>
                <button
                  onClick={() => setStepMetric("time")}
                  className={`px-3 py-1 text-sm transition-colors ${stepMetric === "time" ? "bg-background text-muted-foreground" : "hover:bg-muted cursor-pointer"}`}
                >
                  Time
                </button>
              </div>
            </div>
          </div>
        </div>
        {stepStats.length > 0 ? (
          <BarChart
            data={stepStats.slice(0, 15)}
            labelKey="step"
            valueKey={stepMetric === "tokens" ? "mean_tokens" : "mean_time"}
            title={stepMetric === "tokens" ? "Mean Tokens per Step" : "Mean Time per Step (s)"}
            sortBy={stepSort}
            onSortChange={setStepSort}
            stacked={stepMetric === "tokens"}
            inputKey="mean_input_tokens"
            outputKey="mean_output_tokens"
          />
        ) : (
          <p className="text-muted-foreground">No step data available.</p>
        )}
      </section>

      {/* Projects Table */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">All Projects</h2>
          <span className="text-sm text-muted-foreground">{projects.length} projects</span>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border shadow-xs">
          <table className="min-w-full divide-y divide-border/70 text-left text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Project</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Iterations</th>
                <th className="px-4 py-3 font-medium text-right">Tokens</th>
                <th className="px-4 py-3 font-medium text-right">Time</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 font-medium text-center">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {projects.map(project => (
                <tr key={project.project_id} className="bg-card hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <div>
                      <Link to={`/project/${project.project_id}`} className="font-medium hover:underline">
                        {project.title || project.project_id}
                      </Link>
                      <p className="text-xs text-muted-foreground truncate max-w-xs">{project.topic}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <StatusBadge status={project.status} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{project.iterations}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatNumber(project.total_tokens)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatDuration(project.total_time)}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(project.timestamp).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => handleDeleteClick(project.project_id, project.title)}
                      className="inline-flex items-center justify-center rounded p-1 text-red-500 hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-900/30 cursor-pointer"
                      title="Delete project"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {projects.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    No projects found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Delete Confirmation Popover */}
      {deleteTarget && (
        <DeletePopover
          projectId={deleteTarget.id}
          projectTitle={deleteTarget.title}
          onClose={handleDeleteClose}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  )
}
