const SPRITE = 64

// Снежинки рисуются один раз в маленькие картинки, дальше canvas их только копирует.
export function makeSprite(crystal: boolean, shaded: boolean): HTMLCanvasElement {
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
