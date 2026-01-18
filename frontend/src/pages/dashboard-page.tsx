import { useEffect, useState, useMemo } from "react"
import { Link } from "react-router-dom"
import { X } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table"
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from "@/components/ui/empty"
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
            <ToggleGroup 
              type="single" 
              value={sortBy} 
              onValueChange={(val) => val && onSortChange(val as "name" | "value")}
              variant="outline"
              size="sm"
            >
              <ToggleGroupItem value="name">Name</ToggleGroupItem>
              <ToggleGroupItem value="value">Value</ToggleGroupItem>
            </ToggleGroup>
          </div>
        )}
      </div>
      <Table>
        <TableBody>
          {data.map((item, i) => {
            const inputVal = stacked && inputKey ? (item[inputKey] || 0) : 0
            const outputVal = stacked && outputKey ? (item[outputKey] || 0) : 0
            const totalVal = stacked ? inputVal + outputVal : (item[valueKey] || 0)
            const inputPct = (inputVal / maxValue) * 100
            const outputPct = (outputVal / maxValue) * 100
            const totalPct = (totalVal / maxValue) * 100
            
            return (
              <TableRow key={i} className="border-0">
                <TableCell className="text-sm text-muted-foreground whitespace-nowrap pr-3 py-1">{item[labelKey]}</TableCell>
                <TableCell className="w-full py-1">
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
                </TableCell>
                <TableCell className="w-16 text-sm text-right tabular-nums pl-3 py-1">{formatNumber(totalVal)}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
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
        <div className="space-y-2">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-5 w-96" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-64 rounded-lg" />
        <Skeleton className="h-96 rounded-lg" />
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
        <StatsCard title="Total Steps" value={iterations.length} />
        <StatsCard title="Total Tokens" value={formatNumber(totalTokens)} subtitle={`in ${formatDuration(totalTime)} generation time`} />
      </section>

      {/* Agent Stats */}
      <section className="grid gap-6">
        <div className="rounded-lg border border-border bg-card p-6 shadow-xs">
          <h2 className="mb-4 text-lg font-semibold">Agent Token Stats</h2>
          {detailedAgentStats.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Agent</TableHead>
                  <TableHead className="text-center">Count</TableHead>
                  <TableHead className="text-center">Mean Input</TableHead>
                  <TableHead className="text-center">Mean Output</TableHead>
                  <TableHead className="text-center">Tokens SD</TableHead>
                  <TableHead className="text-center">Mean Time</TableHead>
                  <TableHead className="text-center">Time SD</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-muted-foreground">
                {detailedAgentStats.map(stat => (
                  <TableRow key={stat.agent}>
                    <TableCell className="font-medium text-foreground">{stat.agent.replace(/_/g, " ")}</TableCell>
                    <TableCell className="text-center tabular-nums">{stat.count}</TableCell>
                    <TableCell className="text-center tabular-nums">{formatNumber(stat.mean_input)}</TableCell>
                    <TableCell className="text-center tabular-nums">{formatNumber(stat.mean_output)}</TableCell>
                    <TableCell className="text-center tabular-nums">±{formatNumber(stat.std_tokens)}</TableCell>
                    <TableCell className="text-center tabular-nums">{formatDuration(stat.mean_time)}</TableCell>
                    <TableCell className="text-center tabular-nums">±{formatDuration(stat.std_time)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <Empty className="border-0 p-8">
              <EmptyHeader>
                <EmptyTitle>No agent stats</EmptyTitle>
                <EmptyDescription>No agent stats available yet.</EmptyDescription>
              </EmptyHeader>
            </Empty>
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
              <ToggleGroup 
                type="single" 
                value={stepMetric} 
                onValueChange={(val) => val && setStepMetric(val as "tokens" | "time")}
                variant="outline"
                size="sm"
              >
                <ToggleGroupItem value="tokens">Tokens</ToggleGroupItem>
                <ToggleGroupItem value="time">Time</ToggleGroupItem>
              </ToggleGroup>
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
          <Empty className="border-0 p-8">
            <EmptyHeader>
              <EmptyTitle>No step data</EmptyTitle>
              <EmptyDescription>No step data available yet.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>

      {/* Projects Table */}
      <section className="rounded-lg border border-border bg-card p-6 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">All Projects</h2>
          <span className="text-sm text-muted-foreground">{projects.length} projects</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Project</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Iterations</TableHead>
              <TableHead className="text-right">Tokens</TableHead>
              <TableHead className="text-right">Time</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-center">Delete</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="text-muted-foreground">
            {projects.map(project => (
              <TableRow key={project.project_id}>
                <TableCell>
                  <div>
                    <Link to={`/tutorial/${project.project_id}`} className="font-medium text-foreground hover:underline">
                      {project.title || project.project_id}
                    </Link>
                    <p className="text-xs truncate max-w-xs">{project.topic}</p>
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <StatusBadge status={project.status} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{project.iterations}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(project.total_tokens)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatDuration(project.total_time)}</TableCell>
                <TableCell>
                  {new Date(project.timestamp).toLocaleDateString()}
                </TableCell>
                <TableCell className="text-center">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDeleteClick(project.project_id, project.title)}
                    className="text-red-500 hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-900/30"
                    title="Delete project"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {projects.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="h-32">
                  <Empty className="border-0">
                    <EmptyHeader>
                      <EmptyTitle>No projects</EmptyTitle>
                      <EmptyDescription>No projects found.</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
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
