import { Link } from "react-router-dom"
import { AlertTriangleIcon } from "lucide-react"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Project } from "@/lib/api"
import { timeAgo } from "@/lib/utils"


export function ProjectCard({ project }: { project: Project }) {
  const id = project.project_id ?? project.title
  const createdAgo = project.timestamp ? timeAgo(project.timestamp) : undefined
  const isFailed = project.status === "failure"

  return (
    <Link
      key={id}
      to={project.project_id ? `/tutorial/${encodeURIComponent(project.project_id)}` : "#"}
      className="block h-full"
    >
      <Card
        className="h-full bg-card border border-border transition-all duration-300 hover:border-muted-foreground/50 hover:brightness-150"
      >
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-primary font-bold">{project.title}</CardTitle>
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
          {project.tagline ?? (createdAgo ? `Created: ${createdAgo}` : undefined)}
        </CardContent>
        <CardFooter className="text-muted-foreground">
          <span>created {createdAgo}</span>
        </CardFooter>
      </Card>
    </Link>
  )
}
