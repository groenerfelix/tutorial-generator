import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { Sparkles, AlertCircle } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Spinner } from "@/components/ui/spinner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Field, FieldLabel, FieldContent, FieldDescription } from "@/components/ui/field"
import { generateProject } from "@/lib/api"

export default function GeneratorForm({ initialTopic = "" }: { initialTopic?: string }) {
  const [topic, setTopic] = useState(initialTopic)
  const [userInfo, setUserInfo] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  async function onGenerate() {
    setError(null)
    if (!topic.trim()) {
      setError("Please enter a topic.")
      return
    }
    setLoading(true)
    const res = await generateProject(topic.trim(), userInfo.trim())
    setLoading(false)

    if (!res.ok) {
      // rate-limit special handling
      if (res.status === 429) {
        const detail = res.data?.detail ?? res.data
        // detail may be an object with message, today_count and limit
        if (detail && typeof detail === "object") {
          const msg = detail.message ?? "Daily project limit reached"
          const cnt = detail.today_count ?? detail.todayCount ?? detail.today_projects ?? null
          const lim = detail.limit ?? detail.projects_daily_limit ?? null
          console.log(`${msg} (${cnt}/${lim})`)
          setError(msg)
        } else {
          setError("Daily project limit reached")
        }
        return
      }

      // try to show a helpful message from backend for other errors
      const backendMsg = res.data?.detail ?? res.data?.message ?? JSON.stringify(res.data)
      setError(`Request failed (${res.status}): ${backendMsg}`)
      return
    }

    const projectId = res.data?.project_id
    if (!projectId) {
      setError("No project id returned from server.")
      return
    }

    navigate(`/tutorial/${encodeURIComponent(projectId)}`)
  }

  return (
    <div className="w-full max-w-lg mt-8 space-y-4">
      <Field>
        <FieldLabel className="sr-only">Topic</FieldLabel>
        <FieldContent>
          <Input
            type="text"
            placeholder="Start by entering a topic like 'React hooks'..."
            className="h-12 text-lg border-primary focus-visible:ring-primary"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </FieldContent>
      </Field>

      <div
        className={`space-y-4 transition-all duration-500 ease-in-out ${
          topic ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-4 pointer-events-none"
        }`}
      >
        <Field>
          <FieldLabel className="sr-only">Additional Info</FieldLabel>
          <FieldContent>
            <Textarea
              placeholder="(Optional) Add additional information about yourself such as goals, interests, education"
              className="min-h-[120px] text-base resize-none"
              disabled={!topic}
              value={userInfo}
              onChange={(e) => setUserInfo(e.target.value)}
            />
            <FieldDescription className="text-center">This will take a couple of minutes.</FieldDescription>
          </FieldContent>
        </Field>

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Button size="lg" className="w-full text-lg h-12" disabled={!topic || loading} onClick={onGenerate}>
          {loading ? (
            <>
              <Spinner className="mr-2 h-5 w-5" />
              Generating...
            </>
          ) : (
            <>
              Generate your tutorial!
              <Sparkles className="ml-2 h-5 w-5" />
            </>
          )}
        </Button>
      </div>
    </div>
  )
}
