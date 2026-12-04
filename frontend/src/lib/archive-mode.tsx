import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { ARCHIVE_MODE_FORCED, probeBackend } from "@/lib/archive"

type ArchiveModeValue = {
  archiveMode: boolean
  ready: boolean
}

const ArchiveModeContext = createContext<ArchiveModeValue>({
  archiveMode: ARCHIVE_MODE_FORCED,
  ready: ARCHIVE_MODE_FORCED,
})

/**
 * Provide archive-mode state to the app. Forced by VITE_ARCHIVE_MODE, otherwise
 * inferred by probing the backend once on mount.
 */
export function ArchiveModeProvider({ children }: { children: ReactNode }) {
  const [archiveMode, setArchiveMode] = useState(ARCHIVE_MODE_FORCED)
  const [ready, setReady] = useState(ARCHIVE_MODE_FORCED)

  useEffect(() => {
    if (ARCHIVE_MODE_FORCED) return

    let cancelled = false
    probeBackend().then((alive) => {
      if (cancelled) return
      setArchiveMode(!alive)
      setReady(true)
    })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <ArchiveModeContext.Provider value={{ archiveMode, ready }}>
      {children}
    </ArchiveModeContext.Provider>
  )
}

/** Read archive-mode state from the nearest ArchiveModeProvider. */
export function useArchiveMode(): ArchiveModeValue {
  return useContext(ArchiveModeContext)
}
