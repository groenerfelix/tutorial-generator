import { Route, Routes } from "react-router-dom"
import { useEffect, useState } from "react"
import { fetchProjects } from "@/lib/api"
import type { Project } from "@/lib/api"

import Header from "@/components/header"

import { CatalogPage } from "@/pages/catalog-page"
import { DashboardPage } from "@/pages/dashboard-page"
import { LandingPage } from "@/pages/landing-page"
import { TutorialPage } from "@/pages/tutorial-page"

export function App() {
    const [projects, setProjects] = useState<Project[]>([])

    useEffect(() => {
        let mounted = true
        fetchProjects()
            .then((data) => {
                if (mounted) setProjects(data)
            })
            .catch((err) => console.error("Failed to load projects:", err))
        return () => {
            mounted = false
        }
    }, [])

    const publicProjects = projects.filter((p) => p.status === "public")

    return (
        <div className="dark h-screen flex flex-col bg-background text-foreground select-none scroll-smooth">
            <Header />
            <main className="flex-1 flex flex-col overflow-auto">
                <Routes>
                    <Route path="/" element={<LandingPage projects={publicProjects} />} />
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/catalog" element={<CatalogPage projects={projects} />} />
                    <Route path="/tutorial/:id" element={<TutorialPage />} />
                </Routes>
            </main>
        </div>
    )
}

export default App