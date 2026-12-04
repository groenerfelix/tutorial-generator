import { useEffect, useMemo, useState } from "react"
import { Search } from "lucide-react"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyMedia } from "@/components/ui/empty"
import { fetchProjects, type Project } from "@/lib/api"
import { fetchExamples } from "@/lib/archive"
import { useArchiveMode } from "@/lib/archive-mode"
import { ProjectCard } from "@/components/project-card"


export function CatalogPage() {
  const { archiveMode, ready: archiveReady } = useArchiveMode()
  const [projects, setProjects] = useState<Project[]>([])
  const [query, setQuery] = useState("")
  const [debounced, setDebounced] = useState("")
  const [includeFailures, setIncludeFailures] = useState(false)

  useEffect(() => {
    if (!archiveReady) return
    let mounted = true
    const loader = archiveMode ? fetchExamples() : fetchProjects()
    loader
      .then((data) => {
        if (mounted) setProjects(data)
      })
      .catch((err) => console.error("Failed to load projects:", err))
    return () => {
      mounted = false
    }
  }, [archiveMode, archiveReady])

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
    <div id="start" className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-10 px-6 py-16">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Catalog</h1>
        <p className="text-muted-foreground">
          {archiveMode
            ? "Browse curated example tutorials from this archived demo."
            : "Look through previously generated tutorials."}
        </p>
      </header>

      <section className="flex w-full items-center gap-4 flex-col sm:flex-row">
        <div className="w-full max-w-md">
          <InputGroup>
            <InputGroupInput id="input-group-url" placeholder="Start typing a keyword" value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
            <InputGroupAddon align="inline-start">
              <Search />
            </InputGroupAddon>
          </InputGroup>
        </div>
        {!archiveMode && (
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
        )}
      </section>

      <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 pb-16">
        {filtered.length === 0 ? (
          <div className="col-span-full">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search className="h-6 w-6" />
                </EmptyMedia>
                <EmptyTitle>No projects found</EmptyTitle>
                <EmptyDescription>
                  Try adjusting your search or filters to find what you're looking for.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </div>
        ) : (
          filtered.map((p) => (
            <ProjectCard key={p.project_id ?? p.title} project={p} />
          ))
        )}
        </section>
    </div>
  )
}
