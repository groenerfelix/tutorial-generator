import { useCallback, useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowRight } from "lucide-react"
import { motion, stagger, type Variants, useInView, useMotionValueEvent, useScroll, useTransform } from "motion/react"
import { Card } from "@/components/ui/card"
import { fetchProjects, type Project } from "@/lib/api"
import { fetchExamples } from "@/lib/archive"
import { useArchiveMode } from "@/lib/archive-mode"
import GeneratorForm from "@/components/generator-form"
import { ProjectCard } from "@/components/project-card"

export function LandingPage() {
  const scrollContainerRef = useRef<HTMLElement | null>(null)
  const galleryBottomRef = useRef<HTMLDivElement>(null)
  const stepOneBottomRef = useRef<HTMLDivElement>(null)
  const stepTwoBottomRef = useRef<HTMLDivElement>(null)
  const stepThreeBottomRef = useRef<HTMLDivElement>(null)
  const { scrollY } = useScroll({ container: scrollContainerRef })
  const shimmerOpacity = useTransform(scrollY, [0, 260], [0.32, 0])
  const galleryInView = useInView(galleryBottomRef, { once: true })
  const stepOneInView = useInView(stepOneBottomRef, { once: true })
  const stepTwoInView = useInView(stepTwoBottomRef, { once: true })
  const stepThreeInView = useInView(stepThreeBottomRef, { once: true })
  const { archiveMode, ready: archiveReady } = useArchiveMode()
  const [projects, setProjects] = useState<Project[]>([])
  const [projectsLoaded, setProjectsLoaded] = useState(false)
  const [shimmerDismissed, setShimmerDismissed] = useState(false)
  const galleryAnimationReady = galleryInView && projectsLoaded
  const galleryGridVariants: Variants = {
    hidden: {},
    visible: {
      transition: {
        when: "beforeChildren",
        delayChildren: stagger(0.18),
      },
    },
  }
  const galleryCardVariants: Variants = {
    hidden: {
      opacity: 0,
      x: "100vw",
    },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        type: "spring",
        stiffness: 120,
        damping: 19,
      },
    },
  }
  const howItWorksLeftVariants: Variants = {
    hidden: {
      opacity: 0,
      x: "-100vw",
    },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        type: "spring",
        stiffness: 100,
        damping: 20,
      },
    },
  }
  const howItWorksRightVariants: Variants = {
    hidden: {
      opacity: 0,
      x: "100vw",
    },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        type: "spring",
        stiffness: 100,
        damping: 20,
      },
    },
  }

  const setPageElement = useCallback((element: HTMLDivElement | null) => {
    scrollContainerRef.current = element?.parentElement ?? null
  }, [])

  useEffect(() => {
    if (!archiveReady) return
    let mounted = true
    setProjectsLoaded(false)
    const loader = archiveMode ? fetchExamples() : fetchProjects()
    loader
      .then((data) => {
        if (mounted) setProjects(data.filter((p) => p.status === "public"))
      })
      .catch((err) => console.error("Failed to load projects:", err))
      .finally(() => {
        if (mounted) setProjectsLoaded(true)
      })
    return () => {
      mounted = false
    }
  }, [archiveMode, archiveReady])

  useMotionValueEvent(scrollY, "change", (latest) => {
    if (!shimmerDismissed && latest >= 260) setShimmerDismissed(true)
  })

  return (
    <div ref={setPageElement} className="flex min-h-screen flex-col">
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-40 overflow-hidden"
        style={{
          opacity: shimmerDismissed ? 0 : shimmerOpacity,
          maskImage: "linear-gradient(to top, black 0%, black 58%, transparent 100%)",
          WebkitMaskImage: "linear-gradient(to top, black 0%, black 58%, transparent 100%)",
        }}
      >
        <div
          className="absolute inset-x-[-10%] bottom-[-45%] h-full blur-3xl"
          style={{
            background:
              "radial-gradient(ellipse at bottom center, var(--primary) 0%, transparent 72%)",
          }}
        />
      </motion.div>

      {/* Hero Section */}
      <section id="hero" className="relative flex min-h-[80vh] flex-col items-center justify-center px-4 text-center">
        {/* Background Logo */}
        <div className="absolute inset-0 flex mt-[10vh] justify-center pointer-events-none">
          <div
            className="h-[35vh] w-[35vh] bg-primary opacity-[0.15]"
            style={{
              maskImage: "url(images/logo.avif)",
              maskRepeat: "no-repeat",
              maskPosition: "center",
              maskSize: "contain",
              WebkitMaskImage: "url(images/logo.avif)",
              WebkitMaskRepeat: "no-repeat",
              WebkitMaskPosition: "center",
              WebkitMaskSize: "contain",
            }}
          />
        </div>

        <div className="z-10 mx-auto flex max-w-4xl flex-col items-center gap-8 mt-[25vh]">
          <div className="space-y-4">
            <h1 className="text-7xl font-bold tracking-tighter bg-linear-to-br from-foreground to-muted-foreground bg-clip-text text-transparent">
              Topic to Tutorial in Minutes
            </h1>
            <p className="mx-auto max-w-2xl text-xl text-muted-foreground sm:text-2xl font-light">
              Generate your personal interactive learning experience!
            </p>
          </div>

          <GeneratorForm archived={!archiveReady || archiveMode} />
        </div>
      </section>

      {/* Gallery Section */}
      <section className="w-full px-6 py-24">
        <div className="mb-12 flex items-center justify-center">
          <h2 className="text-3xl font-bold tracking-tight">
            {archiveMode ? "Example Tutorials" : "View Recently Generated Tutorials"}
          </h2>
        </div>
        <motion.div
          className="mx-auto grid w-full grid-cols-[repeat(auto-fit,minmax(260px,320px))] justify-center gap-6"
          initial="hidden"
          animate={galleryAnimationReady ? "visible" : "hidden"}
          variants={galleryGridVariants}
        >
          {((projects && projects.length > 0) ? projects.slice(0, 3) : null)?.map((p) => {
            const id = p.project_id
            return (
              <motion.div
                key={id}
                className="h-full w-full"
                variants={galleryCardVariants}
              >
                <ProjectCard project={p} />
              </motion.div>
            )
          })}

          {/* See More Card */}
          <motion.div className="h-full w-full" variants={galleryCardVariants}>
            <Link to="/catalog" className="block h-full">
              <Card
                className="flex flex-col items-center justify-center gap-4 text-center h-full bg-card border border-border transition-all duration-300 hover:border-muted-foreground/50 hover:brightness-150"
              >
                <div className="rounded-full bg-background p-4 shadow-sm">
                  <ArrowRight className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold">See more</h3>
                  <p className="text-sm text-muted-foreground">Explore the full catalog</p>
                </div>
              </Card>
            </Link>
          </motion.div>
        </motion.div>
        <div ref={galleryBottomRef} className="h-px" />
      </section>

      {/* How it Works Section */}
      <section id="how-it-works" className="bg-muted/30 py-32">
        <div className="container mx-auto px-6">
          <div className="mb-24 text-center">
            <h2 className="text-4xl font-bold tracking-tight sm:text-5xl bg-linear-to-br from-primary from-43% to-secondary bg-clip-text text-transparent">How it works</h2>
            <p className="mt-4 text-xl text-muted-foreground">The process behind the scenes.</p>
          </div>

          <div className="space-y-32">
            {/* Step 1 */}
            <div className="relative flex flex-col items-center gap-12 md:flex-row">
              <motion.div
                className="flex-1 space-y-6 text-center md:text-left"
                initial="hidden"
                animate={stepOneInView ? "visible" : "hidden"}
                variants={howItWorksLeftVariants}
              >
                <h3 className="text-2xl font-bold">1. Generate Pedagogical Plan</h3>
                <p className="text-md text-muted-foreground leading-relaxed">
                  We take what you type into the input fields and prompt our first agent to craft a tutorial plan. This formulates the learning objectives and separates the topic into manageable sections. It drafts ideas for interactive elements to enhance engagement. This prompt has been engineered to include the pedagogical theory of multimedia learning.
                </p>
              </motion.div>
              <motion.div
                className="flex-1"
                initial="hidden"
                animate={stepOneInView ? "visible" : "hidden"}
                variants={howItWorksRightVariants}
              >
                <div className="aspect-video rounded-2xl flex items-center justify-center hover:scale-[1.02] transition-transform duration-600">
                  <picture>
                    <source srcSet="images/agent-1.avif" type="image/avif" />
                    <img src="images/agent-1.png" alt="Pedagogic Agent"  className="h-full w-full object-contain rounded-2xl" />
                  </picture>
                </div>
              </motion.div>
              <div ref={stepOneBottomRef} className="absolute bottom-0 h-px w-px" />
            </div>

            {/* Step 2 */}
            <div className="relative flex flex-col items-center gap-12 md:flex-row-reverse">
              <motion.div
                className="flex-1 space-y-6 text-center md:text-left"
                initial="hidden"
                animate={stepTwoInView ? "visible" : "hidden"}
                variants={howItWorksRightVariants}
              >
                <h3 className="text-2xl font-bold">2. Generate Website</h3>
                <p className="text-md text-muted-foreground leading-relaxed">
                  Our second agent takes the pedagogical plan and builds a fully functional interactive tutorial website. It is prompted with guidelines for code and design to create consistent outputs.
                </p>
              </motion.div>
              <motion.div
                className="flex-1"
                initial="hidden"
                animate={stepTwoInView ? "visible" : "hidden"}
                variants={howItWorksLeftVariants}
              >
                <div className="aspect-video rounded-2xl flex items-center justify-center hover:scale-[1.02] transition-transform duration-600">
                  <picture>
                    <source srcSet="images/agent-2.avif" type="image/avif" />
                    <img src="images/agent-2.png" alt="Website Generation Agent" className="h-full w-full object-contain rounded-2xl" />
                  </picture>
                </div>
              </motion.div>
              <div ref={stepTwoBottomRef} className="absolute bottom-0 h-px w-px" />
            </div>

            {/* Step 3 */}
            <div className="relative flex flex-col items-center gap-12 md:flex-row">
              <motion.div
                className="flex-1 space-y-6 text-center md:text-left"
                initial="hidden"
                animate={stepThreeInView ? "visible" : "hidden"}
                variants={howItWorksLeftVariants}
              >
                <h3 className="text-2xl font-bold">3. Review Result and Iterate</h3>
                <p className="text-md text-muted-foreground leading-relaxed">
                  Three reviewer agents analyze the generated website for code quality, usability issues, and alignment with pedagogical theory. Each agent provides feedback and suggests improvements. If any critical issues are found, the website generator agent is prompted to make revisions.
                </p>
              </motion.div>
              <motion.div
                className="flex-1"
                initial="hidden"
                animate={stepThreeInView ? "visible" : "hidden"}
                variants={howItWorksRightVariants}
              >
                <div className="aspect-video rounded-2xl flex items-center justify-center hover:scale-[1.02] transition-transform duration-600">
                  <picture>
                    <source srcSet="images/agent-3.avif" type="image/avif" />
                    <img src="images/agent-3.png" alt="Review and Iterate Agent" className="h-full w-full object-contain rounded-2xl" />
                  </picture>
                </div>
              </motion.div>
              <div ref={stepThreeBottomRef} className="absolute bottom-0 h-px w-px" />
            </div>
          </div>
        </div>
      </section>

      {/* When it works Section */}
      {/* <section className="container mx-auto px-6 py-24">
        <div className="mb-12 text-center">
          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl bg-linear-to-br from-primary from-43% to-secondary bg-clip-text text-transparent">When it works</h2>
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
      </section> */}

      {/* About Section */}
      {/* <section className="bg-muted/30 py-24"> 
        <div className="rounded-[22px] bg-background p-8 md:p-12 text-center space-y-6 max-w-4xl mx-auto border-2 border-primary mb-16">
          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl bg-linear-to-br from-primary from-43% to-secondary bg-clip-text text-transparent">
            Looking for Collaborators!
          </h2>
          <p className="text-xl max-w-2xl mx-auto">
            We unfortunately have to move on to other projects. If this project sparked your interest and you want to continue working on it, please reach out to me (<a href="https://felixgroener.de" target="_blank" className="text-primary hover:underline underline-offset-4">felixgroener.de</a>)!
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
      </section> */}
      
      <section className="container mx-auto px-6 py-24">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold tracking-tight">Check out the Publication!</h2>
          <p className="mt-4 text-md text-muted-foreground mx-auto text-balance">
            Find details on the theoretical foundations and system implementation in our peer-reviewed paper!            
          </p>
          <p className="max-w-2xl mx-auto mt-8 text-sm text-md text-left text-muted-foreground py-4 border-t border-b border-foreground">
            Gröner, F., Verma, A., & Bronowitz, J. (2026). Automatically Generating Interactive Learning Experiences with an LLM-Driven Agentic Pipeline. <i>In Proceedings of the Learning Engineering Research Network Convening (LERN 2026): From Insights to Implementation, Learning Engineering in Action.</i> <a href="https://doi.org/10.59668/2551.25387" target="_blank" rel="noopener noreferrer" data-umami-event="publication-doi-click" className="underline hover:text-foreground underline-offset-4">https://doi.org/10.59668/2551.25387</a>
          </p>
        </div>
        </section>


    </div>
  )
}
