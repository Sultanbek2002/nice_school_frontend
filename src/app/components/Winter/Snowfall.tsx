'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { useSnow, useWinter } from './SeasonProvider'

type Flake = { x: number; y: number; r: number; vy: number; sway: number; phase: number; spin: number; crystal: boolean; alpha: number }

const SPRITE = 64

// Снежинки рисуются один раз в маленькие картинки, дальше canvas их только копирует.
function makeSprite(crystal: boolean, shaded: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = SPRITE
  const g = c.getContext('2d')!
  const m = SPRITE / 2
  g.translate(m, m)
  if (shaded) {
    // На светлом фоне белой снежинке нужен голубой край, иначе её не видно
    g.shadowColor = 'rgba(62,108,160,0.55)'
    g.shadowBlur = 7
  }
  if (!crystal) {
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, m * 0.72)
    grad.addColorStop(0, '#fff')
    grad.addColorStop(0.6, 'rgba(255,255,255,0.95)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.beginPath()
    g.arc(0, 0, m * 0.72, 0, Math.PI * 2)
    g.fill()
    return c
  }
  g.strokeStyle = '#fff'
  g.lineWidth = 4
  g.lineCap = 'round'
  g.beginPath()
  for (let i = 0; i < 6; i++) {
    g.save()
    g.rotate((i * Math.PI) / 3)
    g.moveTo(0, 0); g.lineTo(0, -24)
    g.moveTo(0, -14); g.lineTo(-7, -20)
    g.moveTo(0, -14); g.lineTo(7, -20)
    g.restore()
  }
  g.stroke()
  return c
}

interface Props {
  /** page — на весь экран за содержимым; box — внутри родителя (фото, заставка) */
  mode?: 'page' | 'box'
  className?: string
}

export default function Snowfall({ mode = 'box', className = '' }: Props) {
  const winter = useWinter()
  const [on] = useSnow()
  const pathname = usePathname() || ''
  const ref = useRef<HTMLCanvasElement>(null)

  // Во время тестов и викторин ничего не должно отвлекать
  const focusRoute = /^\/(test|gamequiz)(\/|$)/.test(pathname)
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
