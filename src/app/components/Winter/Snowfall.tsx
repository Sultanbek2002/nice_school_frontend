'use client'

import { useEffect, useRef } from 'react'
import { useFocusRoute, useSnow, useWinter } from './SeasonProvider'
import { makeSprite } from './sprite'

type Flake = { x: number; y: number; r: number; vy: number; sway: number; phase: number; spin: number; crystal: boolean; alpha: number }

interface Props {
  /** page — на весь экран за содержимым; box — внутри родителя (фото, заставка) */
  mode?: 'page' | 'box'
  className?: string
}

export default function Snowfall({ mode = 'box', className = '' }: Props) {
  const winter = useWinter()
  const [on] = useSnow()
  const focusRoute = useFocusRoute()
  const ref = useRef<HTMLCanvasElement>(null)

  const active = winter && on && !(mode === 'page' && focusRoute)

  // По этой метке globals.css меняет стрелку мыши на снежинку
  useEffect(() => {
    if (mode !== 'page' || !active) return
    const root = document.documentElement
    root.dataset.snow = 'on'
    return () => { delete root.dataset.snow }
  }, [active, mode])

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!active || !canvas || !ctx) return

    const shaded = mode === 'page'
    const dot = makeSprite(false, shaded)
    const crystal = makeSprite(true, shaded)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    let w = 0, h = 0, raf = 0, last = 0, visible = true
    let flakes: Flake[] = []

    const spawn = (y: number): Flake => {
      const depth = Math.random() // 0 — далеко, 1 — близко
      const isCrystal = depth > 0.82
      return {
        x: Math.random() * w,
        y,
        r: isCrystal ? 6 + Math.random() * 5 : 1.8 + depth * 3.4,
        vy: 16 + depth * 38,
        sway: 6 + Math.random() * 16,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.8,
        crystal: isCrystal,
        alpha: 0.55 + depth * 0.4,
      }
    }

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h)
      for (const f of flakes) {
        const x = f.x + Math.sin(t * 0.6 + f.phase) * f.sway
        // радиус спрайта больше видимой части, поэтому рисуем с запасом
        const s = f.r * (f.crystal ? 2.6 : 2.8)
        ctx.globalAlpha = f.alpha
        if (f.crystal) {
          ctx.save()
          ctx.translate(x, f.y)
          ctx.rotate(f.phase + t * f.spin)
          ctx.drawImage(crystal, -s / 2, -s / 2, s, s)
          ctx.restore()
        } else {
          ctx.drawImage(dot, x - s / 2, f.y - s / 2, s, s)
        }
      }
    }

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i]
        f.y += f.vy * dt
        if (f.y > h + 14) flakes[i] = spawn(-14)
      }
      draw(now / 1000)
      raf = requestAnimationFrame(frame)
    }

    const run = () => {
      cancelAnimationFrame(raf)
      if (calm.matches) return draw(0) // снег лежит неподвижно
      if (document.hidden || !visible) return
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }

    const resize = () => {
      const nw = canvas.clientWidth, nh = canvas.clientHeight
      if (!nw || !nh) return
      // На телефоне панель браузера меняет высоту при прокрутке — снежинки не пересоздаём
      const fresh = nw !== w || !flakes.length
      w = nw; h = nh
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (fresh) {
        const count = Math.min(Math.round((w * h) / (shaded ? 11000 : 6500)), shaded ? 130 : 60)
        flakes = Array.from({ length: count }, () => spawn(Math.random() * h))
      }
      run()
    }

    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run() })
    io.observe(canvas)
    document.addEventListener('visibilitychange', run)
    calm.addEventListener('change', run)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', run)
      calm.removeEventListener('change', run)
    }
  }, [active, mode])

  if (!active) return null
  return (
    <canvas
      ref={ref}
      aria-hidden
      className={`pointer-events-none inset-0 w-full h-full ${mode === 'page' ? 'fixed z-0' : 'absolute'} ${className}`}
    />
  )
}
