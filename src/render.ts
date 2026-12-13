import type { Grid, Point } from './game'

const MIN_BRIGHTNESS = 0.5
const BRIGHTNESS_STEP = 0.05
const APPLE_PULSE_MS = 1000
const APPLE_PULSE_PEAK = 0.4 // fraction of the cycle where the apple is biggest
const APPLE_MAX_SCALE = 1.3

/** Darkens a #rrggbb colour; factor 1 keeps it as is. */
export function shade(hex: string, factor: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * factor))
  return `rgb(${r},${g},${b})`
}

/** 1 -> 1.3 -> 1, repeating every second. */
export function appleScale(timeMs: number): number {
  const t = (timeMs % APPLE_PULSE_MS) / APPLE_PULSE_MS
  const growth = t < APPLE_PULSE_PEAK ? t / APPLE_PULSE_PEAK : (1 - t) / (1 - APPLE_PULSE_PEAK)
  return 1 + (APPLE_MAX_SCALE - 1) * growth
}

function circle(ctx: CanvasRenderingContext2D, p: Point, pixel: number, scale: number, fill: string) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc((p.x + 0.5) * pixel, (p.y + 0.5) * pixel, (pixel / 2) * scale, 0, Math.PI * 2)
  ctx.fill()
}

export function draw(
  ctx: CanvasRenderingContext2D,
  body: Point[],
  apple: Point,
  grid: Grid,
  pixel: number,
  color: string,
  now: number,
) {
  ctx.clearRect(0, 0, grid.x * pixel, grid.y * pixel)
  body.forEach((p, i) => {
    const brightness = Math.max(MIN_BRIGHTNESS, 1 - i * BRIGHTNESS_STEP)
    circle(ctx, p, pixel, 1, shade(color, brightness))
  })
  circle(ctx, apple, pixel, appleScale(now), color)
}
