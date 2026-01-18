import { useState, useRef, useEffect } from "react"
import { X, Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { deleteProject, type DeleteResult } from "@/lib/api"

type DeletePopoverProps = {
  projectId: string
  projectTitle: string
  onClose: () => void
  onDeleted: (projectId: string) => void
}

export function DeletePopover({ projectId, projectTitle, onClose, onDeleted }: DeletePopoverProps) {
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const popoverRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Show popover and focus input when mounted
  useEffect(() => {
    popoverRef.current?.showPopover()
    inputRef.current?.focus()
  }, [])

  // Handle native popover toggle (for light dismiss)
  function handleToggle(e: React.ToggleEvent<HTMLDivElement>) {
    if (e.newState === "closed" && !loading && !success) {
      onClose()
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!password.trim()) {
      setError("Password is required")
      return
    }

    setLoading(true)
    setError(null)

    const result: DeleteResult = await deleteProject(projectId, password)

    setLoading(false)

    if (result.ok) {
      setSuccess(true)
      // Auto-close after showing success
      setTimeout(() => {
        onDeleted(projectId)
        onClose()
      }, 1500)
    } else {
      setError(result.message)
    }
  }

  return (
    <div
      ref={popoverRef}
      popover="auto"
      onToggle={handleToggle}
      className="m-auto w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-lg backdrop:bg-black/50"
    >
      {/* Header */}
      <div className="mb-4 flex items-start justify-between">
          <div>
            <h3 className="text-lg font-semibold">Delete Project</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Enter password to delete{" "}
              <span className="font-medium text-foreground">"{projectTitle}"</span>
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Success state */}
        {success ? (
          <div className="flex flex-col items-center gap-3 py-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/30">
              <Check className="h-6 w-6 text-green-600 dark:text-green-400" />
            </div>
            <p className="text-sm font-medium text-green-600 dark:text-green-400">
              Project deleted successfully
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Input
                ref={inputRef}
                type="password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                aria-invalid={!!error}
              />
              {error && (
                <p className="text-sm text-destructive">{error}</p>
              )}
            </div>

            <div className="flex gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Spinner className="h-4 w-4" />
                    Deleting...
                  </>
                ) : (
                  "Delete"
                )}
              </Button>
            </div>
          </form>
        )}
    </div>
  )
}
