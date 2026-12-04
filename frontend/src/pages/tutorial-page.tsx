import { Link, useParams } from "react-router-dom"
import { useEffect, useState } from "react"
import { AlertCircle, AlertTriangle, X } from "lucide-react"
import { fetchProjectDetails, type ProjectDetails } from "../lib/api"
import { fetchExampleDetails } from "@/lib/archive"
import { useArchiveMode } from "@/lib/archive-mode"
import { StepsTracker } from "@/components/steps-tracker"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Alert, AlertTitle, AlertDescription, AlertAction } from "@/components/ui/alert"
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyMedia } from "@/components/ui/empty"

type PageState = 
    | { type: "loading" }
    | { type: "not-found" }
    | { type: "error"; message: string }
    | { type: "pending" }
    | { type: "failure" }
    | { type: "ready" }

export function TutorialPage() {
    const { id } = useParams<{ id: string }>()
    const { archiveMode, ready: archiveReady } = useArchiveMode()
    const [pageState, setPageState] = useState<PageState>({ type: "loading" })
    const [showFailureBanner, setShowFailureBanner] = useState(true)
    const [title, setTitle] = useState<string | null>(null)
    const [url, setUrl] = useState<string | null>(null)
    const [startedAt, setStartedAt] = useState<string | null>(null)

    const refetchStatus = () => {
        if (!id || archiveMode) return
        fetchProjectDetails(id)
            .then((res) => {
                setTitle(res.title)
                setStartedAt(res.timestamp)
                updateStateFromStatus(res.status)
            })
            .catch(() => {})
    }

    const updateStateFromStatus = (status: ProjectDetails["status"]) => {
        switch (status) {
            case "pending":
                setPageState({ type: "pending" })
                break
            case "failure":
                setPageState({ type: "failure" })
                break
            case "fatal":
                setPageState({ type: "error", message: "We are very sorry, a fatal error occurred while generating this tutorial. Please try again later." })
                break
            case "unknown":
                setPageState({ type: "error", message: "We are very sorry, an unknown error occurred. Please try again later." })
                break
            case "public":
            case "private":
                setPageState({ type: "ready" })
                break
        }
    }

    useEffect(() => {
        let cancelled = false
        if (!id) {
            setPageState({ type: "error", message: "Missing project ID" })
            return
        }
        if (!archiveReady) return

        setPageState({ type: "loading" })

        if (archiveMode) {
            fetchExampleDetails(id)
                .then((res) => {
                    if (cancelled) return
                    if (!res) {
                        setPageState({ type: "not-found" })
                        return
                    }
                    setTitle(res.title)
                    setStartedAt(res.timestamp)
                    setUrl(res.url)
                    setPageState({ type: "ready" })
                })
                .catch((err: Error) => {
                    if (cancelled) return
                    setPageState({ type: "error", message: err.message })
                })
        } else {
            fetchProjectDetails(id)
                .then((res) => {
                    if (cancelled) return
                    setTitle(res.title)
                    setStartedAt(res.timestamp)
                    updateStateFromStatus(res.status)
                    setUrl(res.url)
                })
                .catch((err: Error) => {
                    if (cancelled) return
                    if (err.message.includes("404")) {
                        setPageState({ type: "not-found" })
                    } else {
                        setPageState({ type: "error", message: err.message })
                    }
                })
        }

        return () => {
            cancelled = true
        }
    }, [id, archiveMode, archiveReady])

    if (pageState.type === "loading") {
        return (
            <div className="flex items-center justify-center min-h-[50vh] gap-3">
                <Spinner className="h-6 w-6" />
                <span className="text-muted-foreground">Loading project...</span>
            </div>
        )
    }

    if (pageState.type === "pending") {
        return (
            <div className="p-8 flex flex-col items-center justify-center min-h-[50vh]">
                <h1 className="text-4xl font-bold mb-2 mt-16 pt-16 pb-8">Generating Tutorial</h1>
                <p className="mb-4">
                    Your project <span className="font-semibold text-primary">{title ?? id}</span> is being generated...
                </p>
                
                <p className="text-sm mb-6 text-muted-foreground">
                    This can take a few minutes. You can leave this page and come back later to check the status.
                </p>
                <div className="border border-light max-w-xl w-full rounded-xl px-6 py-3 m-6">
                    <StepsTracker 
                        projectId={id!} 
                        onFinished={() => refetchStatus()}
                    />
                </div>
                {startedAt && (
                    <p className="text-sm text-muted-foreground pb-16">
                        Started at {new Date(startedAt).toLocaleString()}
                    </p>
                )}
            </div>
        )
    }

    if (pageState.type === "not-found" || !url) {
        return (
            <Empty className="min-h-[50vh]">
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <AlertCircle className="h-6 w-6" />
                    </EmptyMedia>
                    <EmptyTitle>404 - Not Found</EmptyTitle>
                    <EmptyDescription>Project not found</EmptyDescription>
                </EmptyHeader>
                <Button asChild variant="outline">
                    <Link to="/">Back to Home</Link>
                </Button>
            </Empty>
        )
    }

    if (pageState.type === "error") {
        return (
            <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4 p-8">
                <Alert variant="destructive" className="max-w-md">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Error</AlertTitle>
                    <AlertDescription>{pageState.message}</AlertDescription>
                </Alert>
                <Button asChild variant="outline">
                    <Link to="/">Back to Home</Link>
                </Button>
            </div>
        )
    }

    

    return (
        <div className="flex flex-col flex-1 max-w-screen p-0 m-0">
            {pageState.type === "failure" && showFailureBanner && (
                <Alert variant="destructive" className="rounded-none border-x-0 border-t-0 flex justify-center">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                        This tutorial did not pass our quality assurance checks. You can view it anyways.
                    </AlertDescription>
                    <AlertAction>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setShowFailureBanner(false)}
                            className="h-6 w-6"
                            aria-label="Dismiss"
                        >
                            <X className="h-4 w-4" />
                        </Button>
                    </AlertAction>
                </Alert>
            )}
            <iframe
                src={url}
                className="w-full flex-1 border-none"
                title="Tutorial Content"
            />
            <footer>
                <div className="p-4 text-center text-sm text-muted-foreground">
                    Tutorials are generated by artificial intelligence without human oversight and might be inaccurate.
                </div>
            </footer>
        </div>
    )
}
