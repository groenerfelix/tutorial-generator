import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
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
      // try to show a helpful message from backend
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
      <Input
        type="text"
        placeholder="Start by entering a topic..."
        className="h-12 text-lg border-primary focus-visible:ring-primary"
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
      />

      <div
        className={`space-y-4 transition-all duration-500 ease-in-out ${
          topic ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-4 pointer-events-none"
        }`}
      >
        <Textarea
          placeholder="(Optional) Add additional information about yourself such as goals, interests, education"
          className="min-h-[120px] text-base resize-none"
          disabled={!topic}
          value={userInfo}
          onChange={(e) => setUserInfo(e.target.value)}
        />

        <p className="text-muted-foreground"><small>This will take a couple of minutes.</small></p>

        {error ? <p className="text-red-500 text-sm">{error}</p> : null}

        <Button size="lg" className="w-full text-lg h-12" disabled={!topic || loading} onClick={onGenerate}>
          {loading ? "Generating..." : "Generate your tutorial!"}
          <Sparkles className="ml-2 h-5 w-5" />
        </Button>
      </div>
    </div>
  )
}
