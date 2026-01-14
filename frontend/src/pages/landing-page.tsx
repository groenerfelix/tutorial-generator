import { Link } from "react-router-dom"
import { ArrowRight } from "lucide-react"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import type { Project } from "@/lib/api"
import GeneratorForm from "@/components/generator-form"
import { timeAgo } from "@/lib/utils"

export function LandingPage({ projects }: { projects?: Project[] }) {

  return (
    <div className="flex min-h-screen flex-col">
      {/* Hero Section */}
      <section className="relative flex min-h-[75vh] flex-col items-center justify-center overflow-hidden px-4 py-24 text-center">
        {/* Background Logo */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className="h-[75vh] w-[75vh] bg-primary opacity-[0.025]"
            style={{
              maskImage: "url(/logo.png)",
              maskRepeat: "no-repeat",
              maskPosition: "center",
              maskSize: "contain",
              WebkitMaskImage: "url(/logo.png)",
              WebkitMaskRepeat: "no-repeat",
              WebkitMaskPosition: "center",
              WebkitMaskSize: "contain",
            }}
          />
        </div>

        <div className="z-10 mx-auto flex max-w-4xl flex-col items-center gap-8">
          <div className="space-y-4">
            <h1 className="text-6xl font-bold tracking-tighter sm:text-7xl md:text-8xl bg-gradient-to-br from-foreground to-muted-foreground bg-clip-text text-transparent">
              Tutorial Generator
            </h1>
            <p className="mx-auto max-w-2xl text-xl text-muted-foreground sm:text-2xl font-light">
              Generate your personal interactive learning experience!
            </p>
          </div>

          <GeneratorForm />
        </div>
      </section>

      {/* Gallery Section */}
      <section className="container mx-auto px-6 py-24">
        <div className="mb-12 flex items-center justify-center">
          <h2 className="text-3xl font-bold tracking-tight">Recently Generated Tutorials</h2>
        </div>
        
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {((projects && projects.length > 0) ? projects.slice(0, 3) : null)?.map((p) => {
            const id = p.project_id
            return (
              <Link key={id} to={`/tutorial/${encodeURIComponent(id)}`} className="block h-full">
                <Card className="h-full transition-colors bg-muted/30 hover:bg-muted/50 hover:border-primary/50">
                  <CardHeader>
                    <CardTitle className="text-primary">{p.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex-1">
                    {p.tagline ?? ""}
                  </CardContent>
                  <CardFooter className="text-muted-foreground">
                    created {timeAgo(p.timestamp)}
                  </CardFooter>
                </Card>
              </Link>
            )
          })}

          {/* See More Card */}
          <Link to="/catalog" className="block h-full">
            <Card className="flex h-full flex-col items-center justify-center gap-4 border-dashed bg-muted/30 text-center transition-colors hover:bg-muted/50 hover:border-primary/50">
              <div className="rounded-full bg-background p-4 shadow-sm">
                <ArrowRight className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold">See more</h3>
                <p className="text-sm text-muted-foreground">Explore the full catalog</p>
              </div>
            </Card>
          </Link>
        </div>
      </section>

      {/* How it Works Section */}
      <section id="how-it-works" className="bg-muted/30 py-32">
        <div className="container mx-auto px-6">
          <div className="mb-24 text-center">
            <h2 className="text-4xl font-bold tracking-tight sm:text-5xl bg-gradient-to-br from-primary from-43% to-secondary bg-clip-text text-transparent">How it works</h2>
            <p className="mt-4 text-xl text-muted-foreground">The process behind the scenes.</p>
          </div>

          <div className="space-y-32">
            {/* Step 1 */}
            <div className="flex flex-col items-center gap-12 md:flex-row">
              <div className="flex-1 space-y-6 text-center md:text-left">
                <h3 className="text-3xl font-bold">1. Generate Pedagogical Plan</h3>
                <p className="text-lg text-muted-foreground leading-relaxed">
                  We take what you type into the input fields and prompt our first agent to craft a tutorial plan. This formulates the learning objectives and separates the topic into manageable sections. It drafts ideas for interactive elements to enhance engagement. This prompt has been engineered to include the pedagogical theory of multimedia learning.
                </p>
              </div>
              <div className="flex-1">
                <div className="aspect-video rounded-2xl flex items-center justify-center hover:scale-[1.02] transition-transform duration-600">
                  <img src="/agent-1.png" alt="Pedagogic Agent" className="h-full w-full object-contain rounded-2xl" />
                </div>
              </div>
            </div>

            {/* Step 2 */}
            <div className="flex flex-col items-center gap-12 md:flex-row-reverse">
              <div className="flex-1 space-y-6 text-center md:text-left">
                <h3 className="text-3xl font-bold">2. Generate Website</h3>
                <p className="text-lg text-muted-foreground leading-relaxed">
                  Our second agent takes the pedagogical plan and builds a fully functional interactive tutorial website. It is prompted with guidelines for code and design to create consistent outputs.
                </p>
              </div>
              <div className="flex-1">
                <div className="aspect-video rounded-2xl flex items-center justify-center hover:scale-[1.02] transition-transform duration-600">
                  <img src="/agent-2.png" alt="Website Generation Agent" className="h-full w-full object-contain rounded-2xl" />
                </div>
              </div>
            </div>

            {/* Step 3 */}
            <div className="flex flex-col items-center gap-12 md:flex-row">
              <div className="flex-1 space-y-6 text-center md:text-left">
                <h3 className="text-3xl font-bold">3. Review Result and Iterate</h3>
                <p className="text-lg text-muted-foreground leading-relaxed">
                  Three reviewer agents analyze the generated website for code quality, usability issues, and alignment with pedagogical theory. Each agent provides feedback and suggests improvements. If any critical issues are found, the website generator agent is prompted to make revisions.
                </p>
              </div>
              <div className="flex-1">
                <div className="aspect-video rounded-2xl flex items-center justify-center hover:scale-[1.02] transition-transform duration-600">
                  <img src="/agent-3.png" alt="Review and Iterate Agent" className="h-full w-full object-contain rounded-2xl" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      

    </div>
  )
}
