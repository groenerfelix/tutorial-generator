import { useParams } from "react-router-dom"
import { useEffect, useState } from "react"
import { fetchProjectDetails, type ProjectDetails } from "../lib/api"
import { StepsTracker } from "@/components/steps-tracker"
import { Button } from "@/components/ui/button"

type PageState = 
    | { type: "loading" }
    | { type: "not-found" }
    | { type: "error"; message: string }
    | { type: "pending" }
    | { type: "failure" }
    | { type: "ready" }

export function TutorialPage() {
    const { id } = useParams<{ id: string }>()
    const [pageState, setPageState] = useState<PageState>({ type: "loading" })
    const [showFailureBanner, setShowFailureBanner] = useState(true)
    const [title, setTitle] = useState<string | null>(null)
    const [url, setUrl] = useState<string | null>(null)
    const [startedAt, setStartedAt] = useState<string | null>(null)

    const refetchStatus = () => {
        if (!id) return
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

        setPageState({ type: "loading" })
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
                // Check for 404 in the error message
                if (err.message.includes("404")) {
                    setPageState({ type: "not-found" })
                } else {
                    setPageState({ type: "error", message: err.message })
                }
            })

        return () => {
            cancelled = true
        }
    }, [id])

    if (pageState.type === "loading") {
        return <div className="p-4">Loading project...</div>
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
            <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
                <h1 className="text-4xl font-bold text-muted-foreground">404</h1>
                <p className="text-muted-foreground">Project not found</p>
            </div>
        )
    }

    if (pageState.type === "error") {
        return (
            <div className="flex flex-col items-center justify-center min-h-[50vh] gap-4">
                <h1 className="text-2xl font-bold text-red-500">Error</h1>
                <p className="text-red-400">{pageState.message}</p>
                <a href="/">
                    <Button className="mt-4" variant={"outline"}>
                        Back to Home
                    </Button>
                </a>
            </div>
        )
    }

    

    return (
        <div className="flex flex-col flex-1">
            {pageState.type === "failure" && showFailureBanner && (
                <div className="flex justify-center bg-red-950 text-red-500 px-4 py-3 text-center relative gap-2">
                    <span>This tutorial did not pass our quality assurance checks. You can view it anyways.</span>
                    <button
                        onClick={() => setShowFailureBanner(false)}
                        className="hover:text-red-300 transition-colors cursor-pointer"
                        aria-label="Dismiss"
                    >
                        ✕
                    </button>
                </div>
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
