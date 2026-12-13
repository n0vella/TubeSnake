import { useEffect, useRef, useState } from 'preact/hooks'
import {
  advance,
  createSnake,
  Direction,
  enqueueTurn,
  GRID_HEIGHT,
  INITIAL_BODY_LENGTH,
  intervalFor,
  randomPoint,
} from './game'
import { draw } from './render'
import { updateScore } from './utils'

const COLORS = ['#e5e7eb', '#c026d3', '#22c55e', '#0ea5e9', '#be123c']
const DONATE_AFTER_GAMES = [50, 150, 300, 500, 1000]

const KEY_DIRECTIONS: Record<string, Direction> = { w: 'up', a: 'left', s: 'down', d: 'right' }

const storage = chrome.storage ? chrome.storage : browser.storage

const initialGrid = { x: Math.floor((GRID_HEIGHT * 16) / 9), y: GRID_HEIGHT }

/** Ignore keys typed in search bar and comments. */
function isTypingTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target as HTMLElement | null)?.id === 'contenteditable-root'
  )
}

function swallow(e: Event) {
  e.preventDefault()
  e.stopPropagation()
}

export default function App() {
  const [showGame, setShowGame] = useState(true)
  const [showScore, setShowScore] = useState(false)
  const [showDonate, setShowDonate] = useState(false)
  const [score, setScore] = useState(0)
  const [maxScore, setMaxScore] = useState(0)

  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // Mutable game state read by the game loop. It lives outside Preact state so
  // a step only repaints the canvas and re-renders when the score changes.
  const live = useRef({
    body: createSnake(initialGrid),
    apple: randomPoint(initialGrid),
    grid: initialGrid,
    pixel: 0,
    direction: 'down' as Direction,
    color: COLORS[0],
    playing: true,
  })
  live.current.playing = showGame
  const queue = useRef<Direction[]>([])
  const held = useRef(new Map<Direction, number>()) // direction -> keydown timestamp
  const colorIndex = useRef(0)

  function changeColor() {
    colorIndex.current = (colorIndex.current + 1) % COLORS.length
    live.current.color = COLORS[colorIndex.current]
    document.documentElement.style.setProperty('--snake-color', live.current.color)
  }

  function paint() {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    const { body, apple, grid, pixel, color } = live.current
    draw(ctx, body, apple, grid, pixel, color, performance.now())
  }

  /** Fit the grid and the canvas to the player, keeping the grid height constant. */
  function resize(container: HTMLElement, canvas: HTMLCanvasElement) {
    const pixel = container.clientHeight / GRID_HEIGHT
    const grid = { x: Math.floor((container.clientWidth / container.clientHeight) * GRID_HEIGHT), y: GRID_HEIGHT }
    live.current.grid = grid
    live.current.pixel = pixel

    const ratio = window.devicePixelRatio || 1
    canvas.style.width = grid.x * pixel + 'px'
    canvas.style.height = grid.y * pixel + 'px'
    canvas.width = Math.round(grid.x * pixel * ratio)
    canvas.height = Math.round(grid.y * pixel * ratio)
    canvas.getContext('2d')?.setTransform(ratio, 0, 0, ratio, 0, 0)
    paint()
  }

  function restart() {
    const { grid } = live.current
    live.current.direction = 'down'
    live.current.body = createSnake(grid)
    live.current.apple = randomPoint(grid)
    queue.current = []
    setScore(0)
  }

  function endGame() {
    updateScore(live.current.body.length - INITIAL_BODY_LENGTH - 1, ({ max, games }) => {
      setMaxScore(max)
      if (DONATE_AFTER_GAMES.includes(games)) setShowDonate(true)
    })
    restart()
    live.current.playing = false
    setShowGame(false)
  }

  function tick() {
    const state = live.current
    const next = queue.current.shift()
    if (next) state.direction = next

    const { body, outcome } = advance(state.body, state.direction, state.apple, state.grid)
    if (outcome === 'crashed') return endGame()

    state.body = body
    if (outcome === 'ate') {
      state.apple = randomPoint(state.grid)
      setScore(body.length - INITIAL_BODY_LENGTH - 1)
    }
    paint()
  }

  useEffect(() => {
    storage.local.get('max', ({ max }) => setMaxScore(max ?? 0))

    function onKeyDown(e: KeyboardEvent) {
      if (isTypingTarget(e.target)) return

      const key = e.key.toLowerCase()
      const direction = KEY_DIRECTIONS[key]

      if (direction) {
        if (!e.repeat && live.current.playing) {
          queue.current = enqueueTurn(queue.current, live.current.direction, direction)
        }
        if (!held.current.has(direction)) held.current.set(direction, Date.now())
        if (direction === 'down') setShowGame(true)
        swallow(e)
      } else if (key === 'q') {
        changeColor()
        swallow(e)
      } else if (key === 'e') {
        setShowScore((prev) => !prev)
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      const direction = KEY_DIRECTIONS[e.key.toLowerCase()]
      if (direction) held.current.delete(direction)
    }

    const releaseAll = () => held.current.clear()

    document.addEventListener('keydown', onKeyDown, { capture: true })
    document.addEventListener('keyup', onKeyUp, { capture: true })
    window.addEventListener('blur', releaseAll)

    return () => {
      document.removeEventListener('keydown', onKeyDown, { capture: true })
      document.removeEventListener('keyup', onKeyUp, { capture: true })
      window.removeEventListener('blur', releaseAll)
    }
  }, [])

  // While the game is visible: keep the canvas fitted to the player and run the
  // game loop. Holding the key of the current direction for BOOST_DELAY shortens
  // the interval between steps. Nothing runs while the game is hidden.
  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!showGame || !container || !canvas) return

    const observer = new ResizeObserver(() => resize(container, canvas))
    observer.observe(container)

    let timer: ReturnType<typeof setTimeout>
    const loop = () => {
      tick()
      const since = held.current.get(live.current.direction)
      timer = setTimeout(loop, intervalFor(since === undefined ? 0 : Date.now() - since))
    }
    timer = setTimeout(loop, intervalFor(0))

    return () => {
      observer.disconnect()
      clearTimeout(timer)
    }
  }, [showGame])

  if (showDonate) return <DonateDialog onClose={() => setShowDonate(false)} />
  if (!showGame) return null

  return (
    <div className="pointer-events-none absolute z-20 flex h-full w-full">
      <div ref={containerRef} className="flex h-full w-full items-center justify-center">
        {showScore && (
          <div className="absolute top-2 flex w-full justify-start !px-6 text-2xl">
            <span className="score">
              {score} / {maxScore}
            </span>
          </div>
        )}
        <canvas ref={canvasRef} id="snake-grid" />
      </div>
    </div>
  )
}

function DonateDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="pointer-events-none absolute z-20 flex h-full w-full items-center justify-center">
      <div className="pointer-events-auto flex flex-col items-center gap-1 rounded-md !bg-zinc-50 !p-6 text-zinc-900">
        <div className="flex w-full justify-end">
          <span className="cursor-pointer text-2xl hover:scale-110" onClick={onClose}>
            ❌
          </span>
        </div>
        <span className="line-clamp-2 text-center text-3xl">
          😀If you like this game, please
          <br />
          consider support the developer
        </span>
        <a href="https://www.buymeacoffee.com/n0vella" data-goatcounter-click="donate/buymeacofee" target="_blank">
          <img
            src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png"
            alt="Buy Me A Coffee"
            class="!mt-3 h-16 rounded-xl shadow shadow-zinc-300 transition-transform hover:!scale-110"
          />
        </a>
      </div>
    </div>
  )
}
