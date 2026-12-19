'use client'

import { useEffect, useRef, useState } from 'react'
import { useSnow, useWinter } from './SeasonProvider'

/** Снег с сосульками, свисающий с нижнего края шапки сайта. */
export function HeaderSnow() {
  if (!useWinter()) return null
  return (
    <svg aria-hidden className="pointer-events-none absolute left-0 top-full w-full" height="34" style={{ marginTop: -1, filter: 'drop-shadow(0 3px 3px rgba(52,96,146,0.28))' }}>
      <defs>
        <linearGradient id="winter-ice" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#a9d2f0" />
        </linearGradient>
        <pattern id="winter-edge" width="560" height="34" patternUnits="userSpaceOnUse">
          <g fill="url(#winter-ice)">
            <path d="M66 8 L70 27 L75 8Z" />
            <path d="M78 8 L81 18 L85 8Z" />
            <path d="M236 8 L239 20 L243 8Z" />
            <path d="M246 8 L251 32 L256 8Z" />
            <path d="M260 8 L263 17 L266 8Z" />
            <path d="M438 8 L442 24 L447 8Z" />
          </g>
          <path
            fill="#fff"
            d="M0 0 H560 V7 C540 5 530 10 512 10 C490 10 486 5 468 7 C456 14 430 14 420 9 C400 4 386 6 368 8 C346 12 332 8 312 7 C294 7 284 14 258 14 C234 14 228 9 208 8 C184 6 172 12 148 11 C126 10 116 7 100 9 C86 14 66 14 54 10 C36 5 20 9 0 7Z"
          />
        </pattern>
      </defs>
      <rect width="100%" height="34" fill="url(#winter-edge)" />
    </svg>
  )
}

/** Сугроб на верхней кромке фото. */
export function PhotoSnowCap() {
  if (!useWinter()) return null
  return (
    <svg aria-hidden viewBox="0 0 600 46" className="pointer-events-none absolute left-[5%] w-[90%] bottom-full z-10 translate-y-[38%]" style={{ filter: 'drop-shadow(0 4px 4px rgba(30,66,110,0.25))' }}>
      <path fill="#fff" d="M4 30 C30 22 46 12 92 12 C140 12 150 4 206 5 C262 6 284 15 334 12 C390 8 420 3 470 8 C520 12 556 20 596 30 C590 36 574 33 560 36 C540 42 520 34 498 36 C470 40 452 45 424 39 C396 33 372 36 344 39 C312 43 292 35 262 36 C232 37 220 45 190 42 C160 38 146 34 118 37 C90 41 74 37 52 35 C32 33 14 36 4 30Z" />
      <path fill="#dcebf8" d="M52 35 C74 37 90 41 118 37 C146 34 160 38 190 42 C220 45 232 37 262 36 C292 35 312 43 344 39 C372 36 396 33 424 39 C452 45 470 40 498 36 C520 34 540 42 560 36 C520 32 500 31 470 33 C440 36 420 32 390 31 C350 31 330 36 300 32 C262 29 240 33 205 35 C170 35 150 29 118 31 C90 34 74 33 52 35Z" />
    </svg>
  )
}

// Комья снега, которые осыпаются с ели: сдвиг по x, старт по y, радиус, задержка
const CLUMPS = [[-20, -30, 4, 0], [-9, -52, 3, 0.05], [4, -74, 3.5, 0.1], [14, -48, 3, 0], [24, -24, 4.5, 0.08], [-28, -14, 3, 0.14], [8, -28, 3.5, 0.18], [-3, -16, 3, 0.04]]

/** Ель: от нажатия вздрагивает, снег с неё осыпается, а через несколько секунд нарастает снова. */
function Fir({ x, y, s }: { x: number; y: number; s: number }) {
  const [shaken, setShaken] = useState(false)
  useEffect(() => {
    if (!shaken) return
    const id = setTimeout(() => setShaken(false), 4000)
    return () => clearTimeout(id)
  }, [shaken])
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} data-shaken={shaken || undefined} data-fir className="pointer-events-auto cursor-pointer" onClick={() => setShaken(true)}>
      <rect x="-36" y="-100" width="72" height="104" fill="transparent" />
      <g className="fir-body">
        <rect x="-3" y="-10" width="6" height="12" fill="#5b4a42" />
        <path fill="#1d5a5c" d="M0 -96 L17 -66 H9 L25 -40 H14 L33 -8 H-33 L-14 -40 H-25 L-9 -66 H-17Z" />
        <g className="fir-snow">
          <path fill="#fff" d="M0 -96 L17 -66 C10 -70 6 -62 0 -67 C-6 -62 -10 -70 -17 -66Z" />
          <path fill="#f2f8fd" d="M9 -66 L25 -40 C17 -45 13 -35 5 -41 C-2 -36 -8 -44 -14 -38 C-18 -42 -22 -40 -25 -40 L-16 -54 C-8 -48 2 -56 9 -66Z" />
          <path fill="#e6f1fa" d="M14 -40 L33 -8 C25 -14 20 -3 11 -9 C3 -3 -4 -12 -12 -6 C-20 -12 -27 -7 -33 -8 L-20 -29 C-10 -20 4 -27 14 -40Z" />
        </g>
      </g>
      {shaken && CLUMPS.map(([cx, cy, r, delay], i) => (
        <circle key={i} className="fir-clump" cx={cx} cy={cy} r={r} fill="#fff" style={{ '--fall': `${-cy}px`, animationDelay: `${delay}s` } as React.CSSProperties} />
      ))}
    </g>
  )
}

/** Юрта: от нажатия в ней загорается свет и из тюндюка идёт дым. */
function Yurt() {
  const [lit, setLit] = useState(false)
  return (
    <g transform="translate(800 258)" data-lit={lit || undefined} className="winter-yurt pointer-events-auto cursor-pointer" onClick={() => setLit(v => !v)}>
      <ellipse className="yurt-light" cx="0" cy="-14" rx="120" ry="52" fill="url(#winter-glow)" pointerEvents="none" />
      <g className="yurt-light" pointerEvents="none">
        <path className="winter-smoke" d="M3 -84 C-8 -96 14 -104 4 -118 C-4 -130 12 -136 6 -148" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity="0.75" />
      </g>
      <path fill="#f3e9d8" d="M-52 -40 H52 V4 H-52Z" />
      <path fill="#c9383f" d="M-52 -40 H52 V-32 H-52Z" />
      <path d="M-48 -36 l6 -3 l6 3 l6 -3 l6 3 l6 -3 l6 3 l6 -3 l6 3 l6 -3 l6 3 l6 -3 l6 3 l6 -3 l6 3 l6 -3 l6 3" fill="none" stroke="#ffe0a3" strokeWidth="1.6" />
      <path fill="#e4d5bd" d="M-60 -40 C-44 -64 -24 -78 -9 -80 H9 C24 -78 44 -64 60 -40Z" />
      <path fill="#fff" d="M-60 -40 C-44 -64 -24 -78 -9 -80 H9 C24 -78 44 -64 60 -40 C50 -46 44 -38 34 -44 C22 -52 12 -42 0 -48 C-12 -54 -22 -42 -34 -47 C-46 -51 -50 -41 -60 -40Z" />
      <rect x="-9" y="-85" width="18" height="6" rx="3" fill="#8d4a35" />
      <rect x="-13" y="-30" width="26" height="34" rx="2" fill="#8d3a2c" />
      <rect x="-9" y="-26" width="18" height="30" fill="#5d2a24" />
      <rect className="yurt-light" x="-9" y="-26" width="18" height="30" fill="#ffc861" />
      <path d="M0 -26 V4" stroke="#8d3a2c" strokeWidth="2" />
    </g>
  )
}

const depth = (x: number, y: number): React.CSSProperties => ({ transform: `translate(calc(var(--mx, 0) * ${x}px), calc(var(--my, 0) * ${y}px))` })

/** Зимний пейзаж над футером: горы, хребет в духе Сулайман-Тоо, ели и юрта. */
export function WinterLandscape() {
  const winter = useWinter()
  const [snow] = useSnow()
  const ref = useRef<SVGSVGElement>(null)

  // Глубина: слои сдвигаются вслед за мышью, ближние сильнее дальних
  useEffect(() => {
    const svg = ref.current
    if (!winter || !snow || !svg) return
    if (!window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return
    let raf = 0, visible = false
    const move = (e: PointerEvent) => {
      if (!visible || raf || e.pointerType !== 'mouse') return
      raf = requestAnimationFrame(() => {
        raf = 0
        svg.style.setProperty('--mx', ((e.clientX / window.innerWidth) * 2 - 1).toFixed(3))
        svg.style.setProperty('--my', ((e.clientY / window.innerHeight) * 2 - 1).toFixed(3))
      })
    }
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting })
    io.observe(svg)
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      window.removeEventListener('pointermove', move)
      svg.style.removeProperty('--mx')
      svg.style.removeProperty('--my')
    }
  }, [winter, snow])

  if (!winter) return null
  return (
    <svg ref={ref} aria-hidden data-landscape viewBox="0 0 1440 300" preserveAspectRatio="xMidYMax slice" className="pointer-events-none block w-full h-[190px] sm:h-[240px] lg:h-[300px] -mb-px">
      <defs>
        <linearGradient id="winter-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b3cee8" />
          <stop offset="1" stopColor="#dbe9f6" />
        </linearGradient>
        <linearGradient id="winter-ridge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6f97bf" />
          <stop offset="1" stopColor="#b5d0e8" />
        </linearGradient>
        <radialGradient id="winter-glow">
          <stop offset="0" stopColor="#ffcf7a" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffcf7a" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Дальние горы */}
      <g className="winter-layer" style={depth(-5, -2)}>
        <path fill="url(#winter-far)" d="M-60 200 L0 190 L90 120 L150 152 L262 62 L340 128 L420 88 L520 160 L640 96 L730 146 L850 70 L950 138 L1060 52 L1150 122 L1240 84 L1330 142 L1440 92 L1500 130 V320 H-60Z" />
        <g fill="#fff">
          <path d="M262 62 L306 99 L286 95 L270 110 L250 96 L218 97Z" />
          <path d="M420 88 L456 114 L436 112 L424 124 L408 110 L385 106Z" />
          <path d="M640 96 L676 116 L656 116 L644 128 L630 114 L606 114Z" />
          <path d="M850 70 L892 99 L868 97 L854 112 L836 96 L808 97Z" />
          <path d="M1060 52 L1106 89 L1082 85 L1066 102 L1044 86 L1012 92Z" />
          <path d="M1240 84 L1276 107 L1254 106 L1244 118 L1228 104 L1208 99Z" />
        </g>
      </g>

      {/* Пятиглавый хребет */}
      <g className="winter-layer" style={depth(-10, -3)}>
        <path fill="url(#winter-ridge)" d="M180 262 C250 236 280 212 330 190 L372 150 L402 170 L430 162 L476 112 L512 146 L548 138 L600 88 L640 130 L676 134 L722 104 L760 146 L796 150 L836 128 L884 176 C950 204 1000 236 1080 262 V320 H180Z" />
        <g fill="#fff">
          <path d="M372 150 L402 170 L388 169 L376 182 L362 172 L342 179Z" />
          <path d="M476 112 L512 146 L494 141 L482 158 L464 142 L442 149Z" />
          <path d="M600 88 L640 130 L618 122 L606 142 L586 120 L560 127Z" />
          <path d="M722 104 L760 146 L738 136 L726 154 L708 134 L690 125Z" />
          <path d="M836 128 L884 176 L858 162 L842 172 L824 152 L808 143Z" />
        </g>
      </g>

      {/* Снежные холмы и ели */}
      <g className="winter-layer" style={depth(-20, 0)}>
        <path fill="#dceaf7" d="M-60 244 L0 236 C160 204 330 236 500 244 C690 252 840 216 1030 222 C1200 228 1330 210 1440 228 L1500 236 V320 H-60Z" />
        <g>
          <Fir x={70} y={244} s={0.8} /><Fir x={128} y={240} s={1.05} /><Fir x={184} y={246} s={0.7} />
          <Fir x={318} y={252} s={0.75} /><Fir x={548} y={258} s={0.85} /><Fir x={596} y={262} s={0.6} />
          <Fir x={950} y={250} s={0.9} /><Fir x={1004} y={246} s={0.65} />
          <Fir x={1216} y={244} s={0.75} /><Fir x={1272} y={240} s={1.1} /><Fir x={1336} y={244} s={0.8} /><Fir x={1392} y={242} s={0.6} />
        </g>
        <Yurt />
      </g>

      {/* Передний сугроб переходит в цвет футера */}
      <g className="winter-layer" style={depth(-30, 0)}>
        <path fill="#f1f7fd" d="M-60 276 L0 270 C180 246 360 276 560 270 C760 262 900 252 1080 262 C1240 270 1340 252 1440 262 L1500 266 V330 H-60Z" />
      </g>
    </svg>
  )
}
