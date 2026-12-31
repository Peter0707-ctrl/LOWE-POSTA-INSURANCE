import { useEffect, useState } from 'react'

const STORAGE_KEY = 'crest_ny_2027_wishes_seen_v1'
const WISHES_EXPIRES_AT_MS = Date.parse('2027-01-08T00:00:00+03:00')
let hasTriggeredThisLoad = false

const GLYPHS: Record<string, string[]> = {
  '3': ['01110', '10001', '00001', '00110', '00001', '10001', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  color: string
  size: number
}

const BURST_COLORS = ['#FFE27A', '#FF6EC7', '#4AF3FF', '#68FF9A', '#FF9A44', '#B78BFF']

function drawDotMatrixText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  dotPitch: number,
  dotRadius: number,
  color: string,
  glowColor: string,
  alpha: number,
  horizonY: number
) {
  if (alpha <= 0.01) return
  const colsPerChar = 5
  const charGap = 2
  const totalCols = text.length * colsPerChar + Math.max(0, text.length - 1) * charGap
  const totalWidth = (totalCols - 1) * dotPitch
  const totalHeight = 6 * dotPitch
  const startX = centerX - totalWidth / 2
  const startY = centerY - totalHeight / 2

  ctx.save()
  ctx.globalAlpha = Math.min(1, Math.max(0, alpha))
  ctx.shadowBlur = dotPitch * 1.4
  ctx.shadowColor = glowColor
  ctx.fillStyle = color

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const grid = GLYPHS[ch]
    if (!grid) continue
    const baseCol = i * (colsPerChar + charGap)
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (grid[r][c] !== '1') continue
        const px = startX + (baseCol + c) * dotPitch
        const py = startY + r * dotPitch
        ctx.beginPath()
        ctx.arc(px, py, dotRadius, 0, Math.PI * 2)
        ctx.fill()

        if (py < horizonY) {
          const reflectY = horizonY + (horizonY - py) * 0.24
          ctx.save()
          ctx.globalAlpha = alpha * 0.14
          ctx.shadowBlur = 0
          ctx.fillRect(px - dotRadius * 0.6, reflectY, dotRadius * 1.2, dotRadius * 2.2)
          ctx.restore()
        }
      }
    }
  }
  ctx.restore()
}

export function NewYearWishes2027() {
  const [visible, setVisible] = useState(false)
  const [opacity, setOpacity] = useState(1)

  useEffect(() => {
    if (typeof window === 'undefined' || hasTriggeredThisLoad) return
    if (Date.now() >= WISHES_EXPIRES_AT_MS) return
    hasTriggeredThisLoad = true
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === '1') {
        return
      }
      window.localStorage.setItem(STORAGE_KEY, '1')
    } catch {
      return
    }
    const frameId = window.requestAnimationFrame(() => setVisible(true))
    return () => window.cancelAnimationFrame(frameId)
  }, [])

  useEffect(() => {
    if (!visible) return
    const canvas = document.getElementById('ny-2027-wishes-canvas') as HTMLCanvasElement | null
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0
    let width = window.innerWidth
    let height = window.innerHeight

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const stars = Array.from({ length: 70 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.72,
      r: 0.6 + Math.random() * 1.2,
      phase: Math.random() * Math.PI * 2,
    }))

    const skylineBuildings = Array.from({ length: 28 }, (_, idx) => ({
      xFrac: idx / 28,
      wFrac: 1 / 28 + 0.005,
      hFrac: 0.03 + ((idx * 37) % 10) * 0.008,
    }))

    const particles: Particle[] = []
    let mainBurstDone = false
    let rainSeeded = false
    let nextAccentBurst = 3.2

    const spawnBurst = (bx: number, by: number, count: number, speedMax: number, goldBias = false) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.16
        const speed = speedMax * (0.35 + Math.random() * 0.75)
        const color = goldBias
          ? i % 3 === 0
            ? '#FFE89A'
            : '#FFB838'
          : BURST_COLORS[i % BURST_COLORS.length]
        particles.push({
          x: bx,
          y: by,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 1.4 + Math.random() * 0.9,
          color,
          size: 1.6 + Math.random() * 1.8,
        })
      }
    }

    const startMs = performance.now()
    const totalDuration = 8.4

    const tick = (now: number) => {
      const t = (now - startMs) / 1000
      const horizonY = height * 0.77
      const centerX = width * 0.5
      const skyY = height * 0.41

      if (t >= totalDuration) {
        setVisible(false)
        return
      }
      if (t > 7.5) {
        setOpacity(Math.max(0, 1 - (t - 7.5) / 0.9))
      }

      const grad = ctx.createLinearGradient(0, 0, 0, height)
      grad.addColorStop(0, '#04060d')
      grad.addColorStop(0.75, '#0a1020')
      grad.addColorStop(1, '#03050a')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, width, height)

      for (const s of stars) {
        const a = 0.25 + 0.4 * Math.sin(t * 2.2 + s.phase)
        ctx.fillStyle = `rgba(220, 232, 255, ${a.toFixed(2)})`
        ctx.fillRect(s.x * width, s.y * height, s.r, s.r)
      }

      ctx.fillStyle = '#060912'
      for (const b of skylineBuildings) {
        const bh = b.hFrac * height
        ctx.fillRect(b.xFrac * width, horizonY - bh, b.wFrac * width + 1, bh)
      }
      ctx.strokeStyle = 'rgba(180, 145, 78, 0.28)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(0, horizonY - height * 0.015)
      ctx.quadraticCurveTo(width * 0.25, horizonY - height * 0.075, width * 0.5, horizonY - height * 0.015)
      ctx.quadraticCurveTo(width * 0.75, horizonY - height * 0.075, width, horizonY - height * 0.015)
      ctx.stroke()

      const countPitch = Math.max(6, Math.min(width, height) * 0.022)
      const countRadius = countPitch * 0.34
      if (t < 0.65) {
        const fade = t < 0.12 ? t / 0.12 : t > 0.53 ? (0.65 - t) / 0.12 : 1
        drawDotMatrixText(ctx, '3', centerX, skyY, countPitch, countRadius, '#FFE38A', '#FFA62B', fade, horizonY)
      } else if (t < 1.3) {
        const local = t - 0.65
        const fade = local < 0.12 ? local / 0.12 : local > 0.53 ? (0.65 - local) / 0.12 : 1
        drawDotMatrixText(ctx, '2', centerX, skyY, countPitch, countRadius, '#FFE38A', '#FFA62B', fade, horizonY)
      } else if (t < 1.95) {
        const local = t - 1.3
        const fade = local < 0.12 ? local / 0.12 : local > 0.53 ? (0.65 - local) / 0.12 : 1
        drawDotMatrixText(ctx, '1', centerX, skyY, countPitch, countRadius, '#FFE38A', '#FFA62B', fade, horizonY)
      }

      if (t >= 1.95 && t < 2.55) {
        const p = (t - 1.95) / 0.6
        const ry = horizonY - (horizonY - skyY) * (1 - Math.pow(1 - p, 2))
        ctx.save()
        ctx.shadowBlur = 18
        ctx.shadowColor = '#FFD466'
        ctx.fillStyle = '#FFF5C8'
        ctx.beginPath()
        ctx.arc(centerX, ry, 3.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
        particles.push({
          x: centerX + (Math.random() - 0.5) * 4,
          y: ry + 4,
          vx: (Math.random() - 0.5) * 28,
          vy: 60 + Math.random() * 50,
          life: 0,
          maxLife: 0.45,
          color: '#FFBE42',
          size: 1.5,
        })
      }

      if (t >= 2.55 && !mainBurstDone) {
        mainBurstDone = true
        spawnBurst(centerX, skyY, 150, Math.min(width, height) * 0.42, false)
        spawnBurst(centerX, skyY, 65, Math.min(width, height) * 0.24, true)
      }

      if (t >= 2.55 && t < 2.95) {
        const flashAlpha = Math.max(0, 1 - (t - 2.55) / 0.4) * 0.35
        const rad = ctx.createRadialGradient(centerX, skyY, 2, centerX, skyY, Math.min(width, height) * 0.32)
        rad.addColorStop(0, `rgba(255, 248, 210, ${flashAlpha})`)
        rad.addColorStop(1, 'rgba(255, 200, 90, 0)')
        ctx.fillStyle = rad
        ctx.fillRect(0, 0, width, height)
      }

      if (t >= 2.9 && !rainSeeded) {
        rainSeeded = true
        for (let i = 0; i < 120; i++) {
          const rx = centerX + (Math.random() - 0.5) * Math.min(width * 0.55, 360)
          const ry = skyY + (Math.random() - 0.5) * Math.min(height * 0.25, 160)
          particles.push({
            x: rx,
            y: ry,
            vx: (Math.random() - 0.5) * 18,
            vy: 30 + Math.random() * 55,
            life: 0,
            maxLife: 2.0 + Math.random() * 0.9,
            color: i % 2 === 0 ? '#FFE484' : '#FFB938',
            size: 1.4,
          })
        }
      }

      if (t >= nextAccentBurst && t < 6.8) {
        nextAccentBurst += 0.85
        const sideX = width * (0.18 + Math.random() * 0.64)
        const sideY = height * (0.18 + Math.random() * 0.26)
        spawnBurst(sideX, sideY, 55, Math.min(width, height) * 0.22, false)
      }

      const dt = 0.016
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i]
        pt.life += dt
        if (pt.life >= pt.maxLife) {
          particles.splice(i, 1)
          continue
        }
        pt.vx *= 0.97
        pt.vy = pt.vy * 0.97 + 42 * dt
        pt.x += pt.vx * dt
        pt.y += pt.vy * dt
        const alpha = Math.max(0, 1 - pt.life / pt.maxLife)
        ctx.save()
        ctx.globalAlpha = alpha
        ctx.fillStyle = pt.color
        ctx.beginPath()
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2)
        ctx.fill()
        if (pt.y < horizonY) {
          ctx.globalAlpha = alpha * 0.14
          ctx.fillRect(pt.x, horizonY + (horizonY - pt.y) * 0.26, pt.size, pt.size * 2.5)
        }
        ctx.restore()
      }

      if (t >= 3.85) {
        const textFade = Math.min(1, (t - 3.85) / 0.65)
        const yearPitch = Math.max(4.5, Math.min(width * 0.025, height * 0.024))
        drawDotMatrixText(
          ctx,
          '2027',
          centerX,
          height * 0.36,
          yearPitch,
          yearPitch * 0.36,
          '#FFE99B',
          '#FFB02E',
          textFade,
          horizonY
        )

        if (t >= 4.4) {
          const subFade = Math.min(1, (t - 4.4) / 0.65)
          const subPitch = Math.max(2.1, Math.min(width * 0.0085, height * 0.011))
          drawDotMatrixText(
            ctx,
            'HAPPY NEW YEAR',
            centerX,
            height * 0.52,
            subPitch,
            subPitch * 0.36,
            '#FFE18C',
            '#FF9F28',
            subFade,
            horizonY
          )
        }
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
    }
  }, [visible])

  if (!visible) return null

  return (
    <div
      role="dialog"
      aria-label="Happy New Year 2027"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        opacity,
        transition: 'opacity 0.7s ease-out',
        backgroundColor: '#04060d',
        overflow: 'hidden',
      }}
    >
      <canvas id="ny-2027-wishes-canvas" style={{ display: 'block', width: '100%', height: '100%' }} />
      <button
        type="button"
        onClick={() => setVisible(false)}
        style={{
          position: 'fixed',
          top: 16,
          right: 16,
          zIndex: 100000,
          padding: '7px 14px',
          borderRadius: 9999,
          border: '1px solid rgba(255, 226, 138, 0.35)',
          backgroundColor: 'rgba(10, 16, 32, 0.72)',
          color: '#FFE596',
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: '0.04em',
          cursor: 'pointer',
        }}
      >
        Skip
      </button>
    </div>
  )
}
