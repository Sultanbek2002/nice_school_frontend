'use client'

import { useEffect, useRef } from 'react'
import { useFocusRoute, useSnow, useWinter } from './SeasonProvider'
import { makeSprite } from './sprite'

type Bit = { x: number; y: number; vx: number; vy: number; size: number; spin: number; age: number; life: number; crystal: boolean }

const MAX = 110
const STEP = 16 // пикселей пути мыши на одну снежинку

/** Снежинки, которые сыплются за мышью, и снежный взрыв при нажатии. */
export default function SnowTrail() {
  const winter = useWinter()
  const [on] = useSnow()
  const focusRoute = useFocusRoute()
  const active = winter && on && !focusRoute
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!active || !canvas || !ctx) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    const dot = makeSprite(false, true)
    const crystal = makeSprite(true, true)
    let bits: Bit[] = []
    let raf = 0, last = 0, px = -1, py = -1, w = 0, h = 0

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      w = window.innerWidth; h = window.innerHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      ctx.clearRect(0, 0, w, h)
      bits = bits.filter(b => (b.age += dt) < b.life)
      for (const b of bits) {
        b.vy += 70 * dt
        b.vx *= 1 - 1.6 * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        const k = 1 - b.age / b.life
        const s = b.size * (0.5 + k * 0.5)
        ctx.save()
        ctx.globalAlpha = Math.min(1, k * 1.6)
        ctx.translate(b.x, b.y)
        ctx.rotate(b.age * b.spin)
        ctx.drawImage(b.crystal ? crystal : dot, -s / 2, -s / 2, s, s)
        ctx.restore()
      }
      // Снежинок нет — анимация останавливается и не тратит процессор
      raf = bits.length ? requestAnimationFrame(frame) : 0
    }

    const add = (x: number, y: number, vx: number, vy: number, big: boolean) => {
      if (bits.length >= MAX) bits.shift()
      const isCrystal = Math.random() < (big ? 0.6 : 0.4)
      bits.push({
        x, y, vx, vy,
        size: isCrystal ? 13 + Math.random() * (big ? 13 : 7) : 7 + Math.random() * 7,
        spin: (Math.random() - 0.5) * 5,
        age: 0,
        life: 0.7 + Math.random() * 0.6,
        crystal: isCrystal,
      })
      if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(frame)
      }
    }

    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || calm.matches) return
      if (px < 0) { px = e.clientX; py = e.clientY; return }
      const dx = e.clientX - px, dy = e.clientY - py
      const n = Math.min(Math.floor(Math.hypot(dx, dy) / STEP), 6)
      if (!n) return
      for (let i = 1; i <= n; i++) {
        add(px + (dx * i) / n + (Math.random() - 0.5) * 10, py + (dy * i) / n + 8, (Math.random() - 0.5) * 36, 8 + Math.random() * 22, false)
      }
      px = e.clientX; py = e.clientY
    }
    const leave = () => { px = py = -1 }
    // click, а не pointerdown: на телефоне прокрутка пальцем взрыва не даёт
    const click = (e: MouseEvent) => {
      if (calm.matches || e.detail === 0) return // detail 0 — нажали с клавиатуры
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3
        const v = 70 + Math.random() * 90
        add(e.clientX, e.clientY, Math.cos(a) * v, Math.sin(a) * v - 30, true)
      }
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('click', click, true)
    document.documentElement.addEventListener('mouseleave', leave)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('click', click, true)
      document.documentElement.removeEventListener('mouseleave', leave)
    }
  }, [active])

  if (!active) return null
  return <canvas ref={ref} aria-hidden data-snow-trail className="pointer-events-none fixed inset-0 z-[70] h-full w-full" />
}
