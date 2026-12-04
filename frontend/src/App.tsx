import { Navigate, Route, Routes } from "react-router-dom"

import Header from "@/components/header"
import { useArchiveMode } from "@/lib/archive-mode"

import { CatalogPage } from "@/pages/catalog-page"
import { DashboardPage } from "@/pages/dashboard-page"
import { LandingPage } from "@/pages/landing-page"
import { TutorialPage } from "@/pages/tutorial-page"

export function App() {
    const { archiveMode } = useArchiveMode()

    return (
        <div className="dark h-screen w-screen max-w-screen flex flex-col bg-background text-foreground select-none scroll-smooth">
            <Header />
            <main className="flex-1 flex flex-col overflow-y-auto overflow-x-hidden">
                <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route
                        path="/dashboard"
                        element={archiveMode ? <Navigate to="/" replace /> : <DashboardPage />}
                    />
                    <Route path="/catalog" element={<CatalogPage />} />
                    <Route path="/tutorial/:id" element={<TutorialPage />} />
                </Routes>
            </main>
        </div>
    )
}

export default App