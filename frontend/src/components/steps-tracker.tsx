import { useState, useEffect, useRef } from "react"
import { Separator } from "@/components/ui/separator"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import { Skeleton } from "@/components/ui/skeleton"
import { subscribeToTracking, type Step, type ProjectTracking } from "@/lib/api"
import { Check, AlertTriangleIcon } from "lucide-react"

function formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    if (mins === 0) return `${secs} sec`
    if (secs === 0) return `${mins} min`
    return `${mins} min ${secs} sec`
}

function StepItem({ step, isLast, serverTimeOffset }: { step: Step; isLast: boolean; serverTimeOffset: number }) {
    const isCompleted = step.ended_at !== null
    const isInProgress = step.started_at !== null && step.ended_at === null
    const isPending = step.started_at === null
    const foundIssues = step.description.toLowerCase().includes("issue")

    const [elapsed, setElapsed] = useState(0)

    useEffect(() => {
        if (!isInProgress || !step.started_at) {
            setElapsed(0)
            return
        }

        const startTime = new Date(step.started_at).getTime()
        const updateElapsed = () => {
            // Use server time offset to calculate accurate elapsed time
            const serverNow = Date.now() + serverTimeOffset
            setElapsed(Math.floor((serverNow - startTime) / 1000))
        }
        updateElapsed()
        const interval = setInterval(updateElapsed, 1000)
        return () => clearInterval(interval)
    }, [isInProgress, step.started_at, serverTimeOffset])

    const duration = isCompleted && step.started_at && step.ended_at
        ? Math.floor((new Date(step.ended_at).getTime() - new Date(step.started_at).getTime()) / 1000)
        : null

    return (
        <>
            <div className={`flex items-center gap-3 py-2 ${isPending ? "opacity-50" : ""}`}>
                <div className="w-4 h-4 mt-0.5 flex items-center justify-center flex-shrink-0">
                    {isCompleted && !foundIssues && <Check className="text-sm text-primary" />}
                    {isCompleted && foundIssues && <AlertTriangleIcon className="text-sm text-yellow-600" />}
                    {isInProgress && <Spinner className="w-4 h-4" />}
                    {isPending && <span className="text-xs">●</span>}
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium truncate">{step.name}</span>
                        <span className="text-xs text-muted-foreground flex-shrink-0">
                            {isCompleted && duration !== null && formatDuration(duration)}
                            {isInProgress && `${formatDuration(elapsed)} / ~${formatDuration(step.expected_duration_seconds)}`}
                            {isPending && `~${formatDuration(step.expected_duration_seconds)}`}
                        </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{step.description}</p>
                    {isInProgress && (
                        <Progress 
                            className="mt-2 h-1"
                            value={Math.min(95, (elapsed / step.expected_duration_seconds) * 95)}
                        />
                    )}
                </div>
            </div>
            {!isLast && <Separator />}
        </>
    )
}

export type StepsTrackerProps = {
    projectId: string
    onFinished?: (aborted: boolean) => void
}

export function StepsTracker({ projectId, onFinished }: StepsTrackerProps) {
    const [project, setProject] = useState<ProjectTracking | null>(null)
    // Offset = serverTime - clientTime (positive if server is ahead)
    const [serverTimeOffset, setServerTimeOffset] = useState(0)
    const unsubscribeRef = useRef<(() => void) | null>(null)

    useEffect(() => {
        if (unsubscribeRef.current) {
            unsubscribeRef.current()
            unsubscribeRef.current = null
        }

        if (!projectId) return

        const unsubscribe = subscribeToTracking(
            projectId,
            (event) => {
                // Calculate server time offset from the 'now' field
                if (event.now) {
                    const serverTime = new Date(event.now).getTime()
                    const clientTime = Date.now()
                    setServerTimeOffset(serverTime - clientTime)
                }
                if (event.project) {
                    setProject(event.project)
                }
                if (event.event === "finished" || event.event === "aborted") {
                    onFinished?.(event.event === "aborted")
                }
            },
            (error) => {
                console.error("Tracking error:", error)
            }
        )

        unsubscribeRef.current = unsubscribe

        return () => {
            if (unsubscribeRef.current) {
                unsubscribeRef.current()
                unsubscribeRef.current = null
            }
        }
    }, [projectId, onFinished])

    if (!project) {
        return (
            <div className="space-y-3 py-2">
                {[1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-3">
                        <Skeleton className="w-4 h-4 rounded-full" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="h-4 w-3/4" />
                            <Skeleton className="h-3 w-1/2" />
                        </div>
                    </div>
                ))}
            </div>
        )
    }

    return (
        <div className="w-full">
            {project.steps.map((step, index) => (
                <StepItem 
                    key={`${step.name}-${index}`} 
                    step={step} 
                    isLast={index === project.steps.length - 1}
                    serverTimeOffset={serverTimeOffset}
                />
            ))}
        </div>
    )
}

export default StepsTracker
