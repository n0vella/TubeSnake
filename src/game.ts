// Pure game rules: no DOM, no storage, no framework.

export type Direction = 'up' | 'down' | 'left' | 'right'
export type Point = { x: number; y: number }
export type Grid = { x: number; y: number }
export type Outcome = 'moved' | 'ate' | 'crashed'

export const GRID_HEIGHT = 70 // grid squares on height
export const INTERVAL = 40 // ms per step, less is faster
export const BOOST_INTERVAL = 20 // ms per step while the direction key is held
export const BOOST_DELAY = 300 // ms the direction must be held before the boost kicks in
export const INITIAL_BODY_LENGTH = 4
export const MAX_QUEUED_TURNS = 2

const DELTAS: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}

const OPPOSITE: Record<Direction, Direction> = { up: 'down', down: 'up', left: 'right', right: 'left' }

export function intervalFor(heldFor: number): number {
  return heldFor >= BOOST_DELAY ? BOOST_INTERVAL : INTERVAL
}

/** Snake starts in the middle of the grid, heading down. */
export function createSnake(grid: Grid): Point[] {
  const x = Math.floor(grid.x / 2)
  const y = Math.floor(grid.y / 2)
  return Array.from({ length: INITIAL_BODY_LENGTH + 1 }, (_, i) => ({ x, y: y - i }))
}

export function randomPoint(grid: Grid, random: () => number = Math.random): Point {
  return { x: Math.floor(random() * grid.x), y: Math.floor(random() * grid.y) }
}

/** Queues a turn if valid relative to the last planned direction. */
export function enqueueTurn(queue: readonly Direction[], current: Direction, requested: Direction): Direction[] {
  if (queue.length >= MAX_QUEUED_TURNS) return [...queue]
  const last = queue[queue.length - 1] ?? current
  if (requested === last || requested === OPPOSITE[last]) return [...queue]
  return [...queue, requested]
}

export function advance(body: Point[], direction: Direction, apple: Point, grid: Grid) {
  const head = { x: body[0].x + DELTAS[direction].x, y: body[0].y + DELTAS[direction].y }
  const ate = head.x === apple.x && head.y === apple.y
  const next = [head, ...(ate ? body : body.slice(0, -1))]

  const outOfBounds = head.x < 0 || head.x >= grid.x || head.y < 0 || head.y >= grid.y
  const bitSelf = next.slice(1).some((p) => p.x === head.x && p.y === head.y)
  const outcome: Outcome = outOfBounds || bitSelf ? 'crashed' : ate ? 'ate' : 'moved'

  return { body: next, outcome }
}
