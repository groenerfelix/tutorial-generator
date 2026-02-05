import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowRight } from "lucide-react"
import { Card } from "@/components/ui/card"
import { fetchProjects, type Project } from "@/lib/api"
import GeneratorForm from "@/components/generator-form"
import { ProjectCard } from "@/components/project-card"

export function LandingPage() {
  const [projects, setProjects] = useState<Project[]>([])

  useEffect(() => {
    let mounted = true
    fetchProjects()
      .then((data) => {
        if (mounted) setProjects(data.filter((p) => p.status === "public"))
      })
      .catch((err) => console.error("Failed to load projects:", err))
    return () => {
      mounted = false
    }
  }, [])

  return (
    <div className="flex min-h-screen flex-col">
      {/* Hero Section */}
      <section className="relative flex min-h-[50vh] flex-col items-center justify-center px-4 my-24 text-center">
        {/* Background Logo */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className="h-[50vh] w-[50vh] bg-primary opacity-[0.15]"
            style={{
              maskImage: "url(images/logo.png)",
              maskRepeat: "no-repeat",
              maskPosition: "center",
              maskSize: "contain",
              WebkitMaskImage: "url(images/logo.png)",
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
              <ProjectCard key={id} project={p} />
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
                  <img src="images/agent-1.png" alt="Pedagogic Agent" className="h-full w-full object-contain rounded-2xl" />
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
                  <img src="images/agent-2.png" alt="Website Generation Agent" className="h-full w-full object-contain rounded-2xl" />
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
                  <img src="images/agent-3.png" alt="Review and Iterate Agent" className="h-full w-full object-contain rounded-2xl" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* When it works Section */}
      <section className="container mx-auto px-6 py-24">
        <div className="mb-12 text-center">
          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl bg-gradient-to-br from-primary from-43% to-secondary bg-clip-text text-transparent">When it works</h2>
          <p className="mt-4 text-xl text-muted-foreground">
            We suspect that this approach will not work for all topics.            
          </p>
        </div>
        
        <div className="flex flex-col items-center gap-12">
          <div className="w-full max-w-4xl overflow-hidden rounded-xl border bg-card text-card-foreground shadow">
            <img 
              src="images/problem-spectrum.jpg" 
              alt="Problem Spectrum - illustrating suitable topics for interactive tutorials" 
              className="w-full h-auto"
            />
          </div>
          <p className="max-w-3xl text-center text-lg text-muted-foreground">
            Our working hypothesis is that there is a sweet spot of problem complexity that is best suited for this approach. We have yet to conduct a rigorous investigation of the limits.
          </p>
          <p className="max-w-2xl text-left text-lg text-muted-foreground">
            <ul className="space-y-3 text-lg text-muted-foreground">
            <li className="flex gap-2">
              <span className="text-primary font-semibold">•</span>
              <span>If the topic is too simple, such as a simple conversion rate, it will be more effective to just look up the formula.</span>
            </li>
            <li className="flex gap-2">
              <span className="text-primary font-semibold">•</span>
              <span>If it's a skill that needs to be practiced, there are better approaches than exploration.</span>
            </li>
            <li className="flex gap-2">
              <span className="text-primary font-semibold">•</span>
              <span>Our approach works best for more complex topics, such as algorithms and concepts through which the tutorial can guide learners step-by-step and where inputs can be manipulated to see different outcomes.</span>
            </li>
            <li className="flex gap-2">
              <span className="text-primary font-semibold">•</span>
              <span>We also found that some algorithms and systems are too complex to be calculated by the browser (e.g., Fourier transformation).</span>
            </li>
            </ul>
          </p>
        </div>
      </section>

      {/* About Section */}
      <section className="bg-muted/30 py-24">
        {/* Looking for Collaborators Box */}
        <div className="rounded-[22px] bg-background p-8 md:p-12 text-center space-y-6 max-w-4xl mx-auto border-2 border-primary mb-16">
          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl bg-gradient-to-br from-primary from-43% to-secondary bg-clip-text text-transparent">
            Looking for Collaborators!
          </h2>
          <p className="text-xl max-w-2xl mx-auto">
            We unfortunately have to move on to other projects. If this project sparked your interest and you want to continue working on it, please reach out to me (<a href="https://felixgroener.de" className="text-primary hover:underline underline-offset-4">felixgroener.de</a>)!
          </p>
        </div>

        <div className="container mx-auto px-6 space-y-24">
          <div className="mb-12 text-center">
            <h3 className="text-4xl font-bold tracking-tight">Future Directions</h3>
            <p className="max-w-4xl mx-auto mt-4 text-xl text-muted-foreground">
              We are only in the beginning of the Learning Engineering Process cylce. The next steps include implementation, evaluation, and iteration:            
            </p>
          </div>
          <p className="max-w-2xl text-left text-lg text-muted-foreground mx-auto">

            <ul className="space-y-3 text-muted-foreground">
              <li className="flex gap-2">
                <ArrowRight className="h-5 w-5 shrink-0 text-primary" />
                <span><strong>Turning this prototype into a professional product:</strong> User profiles, authentication, quotas, feedback, ...</span>
              </li>
              <li className="flex gap-2">
                <ArrowRight className="h-5 w-5 shrink-0 text-primary" />
                <span><strong>Scientific evaluating the effectiveness:</strong> Run an experiment with real learners, compare our tutorials to learning from textbooks, videos, and ChatGPT</span>
              </li>
              <li className="flex gap-2">
                <ArrowRight className="h-5 w-5 shrink-0 text-primary" />
                <span><strong>Start working on the next generation:</strong> One of the next ideas is to build the tutorial interactively in a chat view where sections are generated sequentially depending on feedback, not all at once.</span>
              </li>
            </ul>
          </p>
        </div>
      </section>
      <section className="container mx-auto px-6 py-24">
        <div className="mb-12 text-center">
          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl bg-gradient-to-br from-primary from-43% to-secondary bg-clip-text text-transparent">Check out the Publication!</h2>
          <p className="mt-4 text-xl text-muted-foreground max-w-4xl mx-auto">
            Find details on the theoretical foundations and system implementation in our peer-reviewed paper!            
          </p>
          <p className="max-w-2xl mx-auto mt-4 text-lg text-md text-left pt-16">
            Gröner, F., Verma, A., & Bronowitz, J. (2026). Automatically Generating Interactive Learning Experiences with an LLM-Driven Agentic Pipeline. <i>In Proceedings of the Learning Engineering Research Network Convening (LERN 2026): From Insights to Implementation, Learning Engineering in Action.</i> <a href="https://doi.org/10.59668/2551.25387" className="text-primary hover:underline underline-offset-4">https://doi.org/10.59668/2551.25387</a>
          </p>
        </div>
        </section>


    </div>
  )
}
