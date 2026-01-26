import { useState, useRef, useEffect } from "react"
import { X, Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { increaseProjectsLimit } from "@/lib/api"

type IncreaseLimitPopoverProps = {
  onClose: () => void
  onIncreased: (newLimit: number) => void
}

export function IncreaseLimitPopover({ onClose, onIncreased }: IncreaseLimitPopoverProps) {
  const [amount, setAmount] = useState(1)
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<number | null>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const amountRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    popoverRef.current?.showPopover && popoverRef.current?.showPopover()
    amountRef.current?.focus()
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!password.trim()) {
      setError("Admin password is required")
      return
    }
    if (!Number.isFinite(Number(amount)) || Number(amount) === 0) {
      setError("Please enter a non-zero amount")
      return
    }

    setLoading(true)
    const res = await increaseProjectsLimit(Number(amount), password.trim())
    setLoading(false)

    if (!res.ok) {
      const bp = res.data?.detail ?? res.data?.message ?? JSON.stringify(res.data)
      setError(`Request failed (${res.status}): ${bp}`)
      return
    }

    const newLimit = res.data?.new_limit
    setSuccess(newLimit ?? 0)
    setTimeout(() => {
      onIncreased(newLimit ?? 0)
      onClose()
    }, 1200)
  }

  return (
    <div
      ref={popoverRef}
      popover="auto"
      className="m-auto w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-lg backdrop:bg-black/50"
    >
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h3 className="text-lg font-semibold">Increase Daily Limit</h3>
          <p className="text-sm text-muted-foreground mt-1">Increase the maximum daily projects allowed.</p>
        </div>
        <button
          onClick={onClose}
          disabled={loading}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors disabled:opacity-50 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {success ? (
        <div className="flex flex-col items-center gap-3 py-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/30">
            <Check className="h-6 w-6 text-green-600 dark:text-green-400" />
          </div>
          <p className="text-sm font-medium text-green-600 dark:text-green-400">Limit updated</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Input
              ref={amountRef}
              type="number"
              placeholder="Amount to add (e.g. 5)"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              disabled={loading}
            />
            <Input
              type="password"
              placeholder="Admin password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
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
              variant="default"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Spinner className="h-4 w-4" />
                  Updating...
                </>
              ) : (
                "Increase"
              )}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
