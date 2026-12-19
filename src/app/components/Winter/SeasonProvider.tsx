'use client'

import { createContext, useCallback, useContext, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'

const SeasonContext = createContext(false)

export function SeasonProvider({ winter, children }: { winter: boolean; children: React.ReactNode }) {
  return <SeasonContext.Provider value={winter}>{children}</SeasonContext.Provider>
}

/** Зима ли сейчас (решает сервер, см. utils/season.ts). */
export const useWinter = () => useContext(SeasonContext)

/** Тесты и викторины: там ничего не должно отвлекать. */
export const useFocusRoute = () => /^\/(test|gamequiz)(\/|$)/.test(usePathname() || '')

// Посетитель может выключить падающий снег — выбор хранится в его браузере.
const KEY = 'nice-snow-off'
const EVENT = 'nice-snow-change'

const read = () => {
  try { return localStorage.getItem(KEY) !== '1' } catch { return true }
}
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb)
  window.addEventListener('storage', cb)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener('storage', cb)
  }
}

export function useSnow(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribe, read, () => true)
  const toggle = useCallback(() => {
    try {
      if (read()) localStorage.setItem(KEY, '1')
      else localStorage.removeItem(KEY)
    } catch { /* хранилище недоступно */ }
    window.dispatchEvent(new Event(EVENT))
  }, [])
  return [on, toggle]
}
