import { Link } from "react-router-dom"
import { useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"
import { AlertTriangleIcon } from "lucide-react"
import type { Project } from "@/lib/api"


export function CatalogPage({ projects }: { projects?: Project[] }) {
  const [query, setQuery] = useState("")
  const [debounced, setDebounced] = useState("")
  const [includeFailures, setIncludeFailures] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 100)
    return () => clearTimeout(t)
  }, [query])

  const filtered = useMemo(() => {
    const q = debounced.trim().toLowerCase()
    if (!projects || projects.length === 0) return []
    
    const statusFilter = (p: Project) => {
      if (p.status === "public") return true
      if (includeFailures && p.status === "failure") return true
      console.log("Filtered out project with status:", p.status)
      return false
    }
    
    if (!q) return projects.filter(statusFilter)
    return projects.filter((p) => {
      return (
        statusFilter(p) &&
        ((p.title && p.title.toLowerCase().includes(q)) ||
        (p.tagline && p.tagline.toLowerCase().includes(q)))
      )
    })
  }, [projects, debounced, includeFailures])

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-10 px-6 py-16">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Catalog</h1>
        <p className="text-muted-foreground">Look through previously generated tutorials.</p>
      </header>

      <section className="flex w-full items-center gap-4">
        <div className="w-full max-w-md">
          <Input value={query} onChange={(e) => setQuery(e.currentTarget.value)} placeholder="Search tutorials" autoComplete="off" />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox 
            id="include-failures" 
            className="cursor-pointer"
            checked={includeFailures} 
            onCheckedChange={(checked) => setIncludeFailures(checked === true)} 
          />
          <Label htmlFor="include-failures" className="text-sm text-muted-foreground cursor-pointer">
            Include failed generations
          </Label>
        </div>
      </section>

      <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.length === 0 ? (
          <p className="text-muted-foreground col-span-full">No projects found.</p>
        ) : (
          filtered.map((p) => {
            const id = p.project_id ?? p.title
            const date = p.timestamp ? new Date(p.timestamp).toLocaleString() : undefined
            const isFailed = p.status === "failure"
            return (
              <Link key={id} to={p.project_id ? `/tutorial/${encodeURIComponent(p.project_id)}` : "#"} className="block h-full">
                <Card className={`h-full transition-colors bg-muted/30 hover:bg-muted/50 hover:border-primary/50`}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-primary">{p.title}</CardTitle>
                      {isFailed && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="text-muted-foreground shrink-0">
                              <AlertTriangleIcon className="size-5" />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            This project did not pass our quality assurance checks.
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1">
                    {p.tagline ?? (date ? `Created: ${date}` : undefined)}
                  </CardContent>
                  <CardFooter className="text-muted-foreground">
                    <span>created {date}</span>
                  </CardFooter>
                </Card>
              </Link>
            )
          })
        )}
      </section>
    </div>
  )
}
