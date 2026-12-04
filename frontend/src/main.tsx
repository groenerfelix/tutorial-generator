import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter } from "react-router-dom"

import "./index.css"
import App from "./App.tsx"
import { ArchiveModeProvider } from "@/lib/archive-mode"

const basename = import.meta.env.BASE_URL.replace(/\/$/, "") || undefined

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <ArchiveModeProvider>
        <App />
      </ArchiveModeProvider>
    </BrowserRouter>
  </StrictMode>
)
