'use client'

import { useEffect, useState } from 'react'
import { GO_API_URL } from '@/utils/apiData'

// Sections stay marked for three days after the admin adds something there.
const WINDOW_MS = 3 * 24 * 60 * 60 * 1000

/**
 * Navbar links (e.g. "/games", "/news") whose section got new content in the
 * last three days. The backend already applies the window; it is checked
 * again here so a page left open for days drops stale badges on refresh.
 */
export function useWhatsNew(): Set<string> {
  const [links, setLinks] = useState<Set<string>>(new Set())

  useEffect(() => {
    let cancelled = false
    fetch(`${GO_API_URL}/api/whats-new`)
      .then(r => (r.ok ? r.json() : null))
      .then((data: { sections?: Record<string, string> } | null) => {
        if (cancelled || !data?.sections) return
        const now = Date.now()
        const fresh = Object.entries(data.sections)
          .filter(([, at]) => now - new Date(at).getTime() < WINDOW_MS)
          .map(([link]) => link)
        setLinks(new Set(fresh))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  return links
}
