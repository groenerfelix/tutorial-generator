import { useState, useEffect, useRef } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Sparkles, AlertCircle, Archive } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Spinner } from "@/components/ui/spinner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Field, FieldLabel, FieldContent, FieldDescription } from "@/components/ui/field"
import { generateProject } from "@/lib/api"

export default function GeneratorForm({
  initialTopic = "",
  archived = false,
}: {
  initialTopic?: string
  archived?: boolean
}) {
  const [topic, setTopic] = useState(initialTopic)
  const [userInfo, setUserInfo] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  const suggestions = [
    "SQL Injections",
    "Database Normalization",
    "Color Theory",
    "Imaginary Numbers",
    "Logic Operators",
    "Binary Arithmetic",
    "Morse Code",
  ]

  const [suggestIdx, setSuggestIdx] = useState(0)
  const [suggestVisible, setSuggestVisible] = useState(true)
  const [focused, setFocused] = useState(false)

  const intervalRef = useRef<number | null>(null)
  const timeoutRef = useRef<number | null>(null)

  useEffect(() => {
    // cycle suggestions every 3s with a small crossfade
    intervalRef.current = window.setInterval(() => {
      setSuggestVisible(false)
      timeoutRef.current = window.setTimeout(() => {
        setSuggestIdx((i) => (i + 1) % suggestions.length)
        setSuggestVisible(true)
      }, 300)
    }, 3000)

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [])

  async function onGenerate() {
    if (archived) return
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
        <FieldLabel className="sr-only">Tutorial Topic</FieldLabel>
        <FieldContent>
          <div className="relative">
            <Input
              type="text"
              placeholder=""
              className="h-12 text-lg border-primary focus-visible:ring-primary"
              value={topic}
              disabled={archived}
              onChange={(e) => setTopic(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
            />

            {/* animated suggestion overlay: static prefix + rotating topic */}
            {!archived && !topic && !focused && (
              <span
                aria-hidden="true"
                className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none flex items-center flex-wrap"
              >
                <span className="">Start by typing a topic like...</span>
                <span
                  className={`inline-block ml-2 transition-all duration-300 ease-in-out text-primary ${
                    suggestVisible ? "opacity-100 translate-x-0" : "opacity-0 translate-x-2"
                  }`}
                >
                  {suggestions[suggestIdx]}
                </span>
              </span>
            )}
            {archived && !topic && (
              <span
                aria-hidden="true"
                className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              >
                Generation disabled
              </span>
            )}
          </div>
        </FieldContent>
      </Field>

      <div
        className={`space-y-4 transition-all duration-500 ease-in-out ${
          archived || topic ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-4 pointer-events-none"
        }`}
      >
        {!archived && (
          <Field>
            <FieldLabel className="sr-only">Additional Info</FieldLabel>
            <FieldContent>
              <Textarea
                placeholder="(Optional) Add additional information about yourself such as goals, interests, education"
                className="min-h-30 text-base resize-none"
                disabled={!topic}
                value={userInfo}
                onChange={(e) => setUserInfo(e.target.value)}
              />
              <FieldDescription className="text-center">This will take a couple of minutes. Your project will be public!</FieldDescription>
            </FieldContent>
          </Field>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Button
          size="lg"
          className="w-full text-lg h-12"
          disabled={archived || !topic || loading}
          onClick={onGenerate}
        >
          {loading ? (
            <>
              <Spinner className="mr-2 h-5 w-5" />
              Generating...
            </>
          ) : archived ? (
            <>
              Generation archived
              <Archive className="ml-2 h-5 w-5" />
            </>
          ) : (
            <>
              Generate your tutorial!
              <Sparkles className="ml-2 h-5 w-5" />
            </>
          )}
        </Button>
      </div>
      {archived && (
        <Alert className="text-left border-amber-400">
          <Archive className="h-4 w-4" />
          <AlertTitle>This demo has been archived</AlertTitle>
          <AlertDescription>
            Live generation is turned off. Find examples of generated tutorials below or in the {" "}
            <Link to="/catalog" className="text-primary underline underline-offset-4">
              catalog
            </Link>.
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}
