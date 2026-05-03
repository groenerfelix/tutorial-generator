import { useEffect, useState, useMemo } from "react"
import { Link } from "react-router-dom"
import { X, ArrowDownWideNarrow, ArrowDownAZ } from "lucide-react"
import { Bar, BarChart, XAxis, YAxis, CartesianGrid } from "recharts"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Card, CardTitle } from "@/components/ui/card"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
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
  fetchStatus,
  type ProjectSummary,
  type Iteration,
} from "@/lib/api"
import { IncreaseLimitPopover } from "@/components/increase-limit-popover"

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

  const statusStyles: Record<string, string> = {
    public: "border-secondary text-secondary",
    private: "border-primary text-primary",
    pending: "border-dotted border-muted-foreground text-muted-foreground",
    failure: "border-destructive text-destructive",
    fatal: "background-destructive",
  }

  const styleClass = statusStyles[status.toLowerCase()] || ""

  return (
    <Badge variant={"outline"} className={styleClass}>
      {status}
    </Badge>
  )
}

function StatsCard({ title, value, subtitle, variant }: { title: string; value: string | number; subtitle?: string; variant?: "default" | "primary" }) {
  return (
    <article className={`space-y-2 rounded-lg border p-6 shadow-xs text-center ${variant === "primary" ? "bg-muted border-border border-2" : "bg-card border-border"}`}>
      <p className={`text-sm ${variant === "primary" ? "text-foreground" : "text-muted-foreground"}`}>{title}</p>
      <p className={`text-3xl font-semibold tracking-tight ${variant === "primary" ? "text-foreground" : ""}`}>{value}</p>
      {subtitle && <p className={`text-xs ${variant === "primary" ? "text-foreground" : "text-muted-foreground"}`}>{subtitle}</p>}
    </article>
  )
}

function StatsCardSkeleton() {
  return (
    <article className={`space-y-2 rounded-lg border p-6 shadow-xs text-center bg-card border-border`}>
      <Skeleton className={`h-4 w-[80%] mx-auto my-2`} />
      <Skeleton className={`h-7.5 w-[30%] mx-auto my-2`} />
      <Skeleton className={`h-3 w-[80%] mx-auto my-2`} />
    </article>
  )
}

const chartConfigTokens = {
  input: {
    label: "Input Tokens",
    color: "var(--primary)",
  },
  output: {
    label: "Output Tokens", 
    color: "var(--secondary)",
  },
} satisfies ChartConfig

const chartConfigTime = {
  time: {
    label: "Time (s)",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig

function StepBarChart({ 
  iterations, 
  loading,
}: { 
  iterations: any[]
  loading: boolean
}) {

  if(loading) {
    return <Skeleton className="h-32 w-full" />
  }
  if(!iterations || iterations.length == 0){
    return (
    <Empty className="border-0 p-8">
      <EmptyHeader>
        <EmptyTitle>No step data</EmptyTitle>
        <EmptyDescription>No step data available yet.</EmptyDescription>
      </EmptyHeader>
    </Empty>
    )
  }

  const [stepMetric, setStepMetric] = useState<"tokens" | "time">("tokens")
  const [stepSort, setStepSort] = useState<"name" | "value">("value")
  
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

  
  // Transform data to use simpler keys for the chart
  const chartData = stepStats.map(d => ({
    step: d.step,
    input: d.mean_input_tokens,
    output: d.mean_output_tokens,
    time: d.mean_time,
  }))

  
  // Test with dummy data to verify chart works
  const testData = [
    { step: "Step 1", input: 1000, output: 500, time: 10 },
    { step: "Step 2", input: 2000, output: 800, time: 15 },
    { step: "Step 3", input: 1500, output: 600, time: 12 },
  ]
  
  // Use test data for now to verify stacked bars work
  const displayData = chartData.length > 0 ? chartData : testData
  
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 mt-1 mb-3">
        <h2 className="text-lg font-semibold text-foreground">
          {stepMetric === "tokens" ? "Mean Tokens per Step" : "Mean Time per Step (s)"}
        </h2>
        <div className="flex flex-row gap-2">
        <div className="flex items-center gap-2">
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
        <div className="flex items-center gap-2">
          <ToggleGroup 
            type="single" 
            value={stepSort} 
            onValueChange={(val) => val && setStepSort(val as "name" | "value")}
            variant="outline"
            size="sm"
            >
            <ToggleGroupItem value="name"><ArrowDownAZ/></ToggleGroupItem>
            <ToggleGroupItem value="value"><ArrowDownWideNarrow/></ToggleGroupItem>
          </ToggleGroup>
        </div>
        </div>
      </div>
      <ChartContainer config={stepMetric === "tokens" ? chartConfigTokens : chartConfigTime} className="h-100 w-full">
        <BarChart
          data={displayData}
          layout="vertical"
          margin={{ right: 28 }}
        >
          <CartesianGrid horizontal={false} />
          <YAxis
            dataKey="step"
            type="category"
            tickLine={false}
            axisLine={false}
            width={160}
            tickFormatter={(value) => value.length > 20 ? value.slice(0, 18) + "…" : value}
            tick={{ fontSize: 11 }}
            className="font-bold"
          />
          <XAxis 
            type="number" 
            tickLine={false}
            axisLine={false}
            tickFormatter={(value) => formatNumber(value)}
          />
          <ChartTooltip
            cursor={false}
            content={<ChartTooltipContent indicator="line" />}
          />
          {/* {stepMetric === "tokens" && <ChartLegend content={<ChartLegendContent />} />} */}
          <Bar
            dataKey={stepMetric === "tokens" ? "input" : "time"}
            stackId={stepMetric === "tokens" ? "stack" : undefined}
            fill={stepMetric === "tokens" ? "var(--secondary)" : "var(--primary)"}
            radius={stepMetric === "tokens" ? [4, 0, 0, 4] : 4}
            animationDuration={500}
            animationEasing="ease-in"
          />
          {stepMetric === "tokens" && (
            <Bar
              dataKey="output"
              stackId="stack"
              fill="var(--primary)"
              radius={[0, 4, 4, 0]}
              animationBegin={500}
              animationDuration={500}
            animationEasing="ease-out"
            />
          )}
        </BarChart>
      </ChartContainer>
    </div>
  )
}

export function DashboardPage() {
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [iterations, setIterations] = useState<Iteration[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // Delete popover state
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null)
  // Limit state
  const [todaysProjects, setTodaysProjects] = useState<number | null>(null)
  const [projectsLimit, setProjectsLimit] = useState<number | null>(null)
  const [showIncreasePopover, setShowIncreasePopover] = useState(false)

  useEffect(() => {
    async function loadData() {
      try {
        const [projectsData, iterationsData, statusData] = await Promise.all([
          fetchProjectsSummary(),
          fetchAllIterations(),
          fetchStatus(),
        ])
        setProjects(projectsData)
        setIterations(iterationsData.iterations)
        setTodaysProjects(statusData.todays_projects ?? null)
        setProjectsLimit(statusData.projects_daily_limit ?? null)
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


 

  return (
    <div className="mx-auto flex max-w-screen flex-col gap-10 px-6 py-16">
      {/* Header */}
      <section className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Admin Dashboard</h1>
          <p className="text-muted-foreground">Check out the stats and insights behind the scenes</p>
        </div>
        <Button onClick={() => setShowIncreasePopover(true)}>Increase daily limit</Button>
      </section>

      {error && (
        <Card className="w-full text-center py-2 text-destructive gap-2 border border-destructive">
          <CardTitle className="text-xl font-bold ">Error:</CardTitle>
          <p className="text-destructive py-2">{error}</p>
        </Card>
      )
  }


      {/* Summary Cards */}
      {loading ? (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <StatsCardSkeleton key={i} />
          ))}
        </section>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatsCard title="Generation Steps" value={last24hIterations.length} subtitle={`in the past 24 hours`} />
          <StatsCard title="New Projects" value={todaysProjects ?? "—"} subtitle={projectsLimit ? `with a daily limit of ${projectsLimit}` : `in the past 24 hours`} variant="primary" />
          <StatsCard title="Total Tokens" value={formatNumber(totalTokens)} subtitle={`in ${iterations.length} steps`} />
        </section>
      )}

      {/* Agent Stats */}
        <section className="rounded-lg border border-border bg-card p-6 shadow-xs">
          <h2 className="text-lg font-semibold mt-1 mb-3">Agent Token Stats</h2>
          <div>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Agent</TableHead>
                  <TableHead className="text-center">Iterations</TableHead>
                  <TableHead className="text-center" colSpan={2}>Tokens (in + out)</TableHead>
                  {/* <TableHead className="text-center">Mean Input</TableHead>
                  <TableHead className="text-center">Mean Output</TableHead>
                  <TableHead className="text-center">Tokens SD</TableHead> */}
                  {/* <TableHead className="text-center">Mean Time</TableHead>
                  <TableHead className="text-center">Time SD</TableHead> */}
                  <TableHead className="text-center" colSpan={2}>Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-muted-foreground">
            {detailedAgentStats.length > 0 ? (
                  detailedAgentStats.map(stat => (
                    <TableRow key={stat.agent}>
                      <TableCell className="text-foreground w-1/6">{stat.agent.charAt(0).toUpperCase()}{stat.agent.slice(1).replace(/_/g, " ")}</TableCell>
                      <TableCell className="text-center tabular-nums w-1/6">{stat.count}</TableCell>
                      {/* <TableCell className="text-center tabular-nums">{formatNumber(stat.mean_input)}</TableCell>
                      <TableCell className="text-center tabular-nums">{formatNumber(stat.mean_output)}</TableCell>
                      <TableCell className="text-center tabular-nums">±{formatNumber(stat.std_tokens)}</TableCell>
                      <TableCell className="text-center tabular-nums">{formatDuration(stat.mean_time)}</TableCell>
                      <TableCell className="text-center tabular-nums">±{formatDuration(stat.std_time)}</TableCell> */}
                      <TableCell className="text-right tabular-nums w-1/8">{formatNumber(stat.mean_input)} + {formatNumber(stat.mean_output)}</TableCell>
                      <TableCell className="text-left tabular-nums w-1/8">(±{formatNumber(stat.std_tokens)})</TableCell>
                      <TableCell className="text-right tabular-nums w-1/8">{formatDuration(stat.mean_time)}</TableCell>
                      <TableCell className="text-left tabular-nums w-1/8">(±{formatDuration(stat.std_time)})</TableCell>
                    </TableRow>
                  ))
            ) : (
              loading ? (
              <>
                  {[1, 2, 3].map((i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={7} className="py-4">
                        <Skeleton className="h-4 w-full" />
                      </TableCell>
                    </TableRow>
                  ))}
                </>
              ) : (
                  // loading completed but no projects returned
                <TableRow>
                  <TableCell colSpan={7} className="h-32">
                    <Empty className="border-0 p-8">
                      <EmptyHeader>
                        <EmptyTitle>No agent stats</EmptyTitle>
                        <EmptyDescription>No agent stats available yet.</EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  </TableCell>
                </TableRow>
                ))}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Step Stats */}
      <section className="rounded-lg border border-border bg-card p-6 shadow-xs">
        <StepBarChart
          iterations={iterations}
          loading={loading}
        />
      </section>

      {/* Projects Table */}
      <section className="rounded-lg border border-border bg-card p-6 shadow-xs">
        <div className="mt-1 mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">All Projects</h2>
          <span className="text-sm text-muted-foreground">{projects.length} projects</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Project</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-center">Iterations</TableHead>
              <TableHead className="text-center">Tokens</TableHead>
              <TableHead className="text-center">Time</TableHead>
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
                <TableCell className="text-center tabular-nums">{project.iterations}</TableCell>
                <TableCell className="text-center tabular-nums">{formatNumber(project.total_tokens)}</TableCell>
                <TableCell className="text-center tabular-nums">{formatDuration(project.total_time)}</TableCell>
                <TableCell>
                  {new Date(project.timestamp).toLocaleDateString()}
                </TableCell>
                <TableCell className="text-center">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDeleteClick(project.project_id, project.title)}
                    className="text-destructive/30 hover:text-destructive"
                    title="Delete project"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {projects.length === 0 && (
              loading ? (
                <>
                  {[1, 2, 3].map((i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={7} className="py-4">
                        <Skeleton className="h-4 w-full" />
                      </TableCell>
                    </TableRow>
                  ))}
                </>
              ) : (
                // loading completed but no projects returned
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
              )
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

      {showIncreasePopover && (
        <IncreaseLimitPopover
          onClose={() => setShowIncreasePopover(false)}
          onIncreased={(newLimit) => setProjectsLimit(newLimit)}
        />
      )}
    </div>
  )
}
