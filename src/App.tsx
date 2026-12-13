import { useEffect, useRef, useState } from 'preact/hooks'
import {
  advance,
  createSnake,
  Direction,
  GRID_HEIGHT,
  INITIAL_BODY_LENGTH,
  intervalFor,
  Point,
  randomPoint,
  turn,
} from './game'
import { updateScore } from './utils'

const COLORS = ['#e5e7eb', '#ef4444', '#22c55e', '#0ea5e9']
const DONATE_AFTER_GAMES = [50, 150, 300, 500, 1000]

const KEY_DIRECTIONS: Record<string, Direction> = { w: 'up', a: 'left', s: 'down', d: 'right' }

const storage = chrome.storage ? chrome.storage : browser.storage

const initialGrid = { x: Math.floor((GRID_HEIGHT * 16) / 9), y: GRID_HEIGHT, pixel: 0 }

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
  const [grid, setGrid] = useState(initialGrid)
  const [body, setBody] = useState<Point[]>(() => createSnake(initialGrid))
  const [apple, setApple] = useState<Point>(() => randomPoint(initialGrid))
  const [showGame, setShowGame] = useState(true)
  const [showScore, setShowScore] = useState(false)
  const [showDonate, setShowDonate] = useState(false)
  const [maxScore, setMaxScore] = useState(0)

  // Mutable game state read by the game loop, which must not depend on renders.
  const live = useRef({ body, apple, grid, direction: 'down' as Direction })
  live.current.grid = grid
  const requested = useRef<Direction>()
  const held = useRef(new Map<Direction, number>()) // direction -> keydown timestamp
  const colorIndex = useRef(0)

  function changeColor() {
    colorIndex.current = (colorIndex.current + 1) % COLORS.length
    document.documentElement.style.setProperty('--snake-color', COLORS[colorIndex.current])
  }

  function placeSnake(nextBody: Point[], nextApple: Point) {
    live.current.body = nextBody
    live.current.apple = nextApple
    setBody(nextBody)
    setApple(nextApple)
  }

  function restart() {
    live.current.direction = 'down'
    requested.current = undefined
    placeSnake(createSnake(live.current.grid), randomPoint(live.current.grid))
  }

  function endGame() {
    updateScore(live.current.body.length - INITIAL_BODY_LENGTH - 1, ({ max, games }) => {
      setMaxScore(max)
      if (DONATE_AFTER_GAMES.includes(games)) setShowDonate(true)
    })
    restart()
    setShowGame(false)
  }

  function tick() {
    const state = live.current
    state.direction = turn(state.direction, requested.current ?? state.direction)
    requested.current = undefined

    const { body: nextBody, outcome } = advance(state.body, state.direction, state.apple, state.grid)
    if (outcome === 'crashed') return endGame()

    placeSnake(nextBody, outcome === 'ate' ? randomPoint(state.grid) : state.apple)
  }

  useEffect(() => {
    storage.local.get('max', ({ max }) => setMaxScore(max ?? 0))

    function onKeyDown(e: KeyboardEvent) {
      if (isTypingTarget(e.target)) return

      const key = e.key.toLowerCase()
      const direction = KEY_DIRECTIONS[key]

      if (direction) {
        requested.current = direction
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

  // Game loop: runs only while the game is visible. Holding the key of the
  // current direction for BOOST_DELAY shortens the interval between steps.
  useEffect(() => {
    if (!showGame) return

    let timer: ReturnType<typeof setTimeout>
    const loop = () => {
      tick()
      const since = held.current.get(live.current.direction)
      timer = setTimeout(loop, intervalFor(since === undefined ? 0 : Date.now() - since))
    }
    timer = setTimeout(loop, intervalFor(0))

    return () => clearTimeout(timer)
  }, [showGame])

  if (showDonate) return <DonateDialog onClose={() => setShowDonate(false)} />
  if (!showGame) return null

  return (
    <div className="pointer-events-none absolute z-20 flex h-full w-full">
      <div
        ref={(gameRef) => {
          if (!gameRef) return

          const newGrid = {
            y: GRID_HEIGHT,
            pixel: gameRef.clientHeight / GRID_HEIGHT,
            x: Math.floor((gameRef.clientWidth / gameRef.clientHeight) * GRID_HEIGHT),
          }

          if (newGrid.x != grid.x || newGrid.pixel != grid.pixel) setGrid(newGrid)
        }}
        className="flex h-full w-full items-center justify-center"
      >
        {showScore && (
          <div className="absolute top-2 flex w-full justify-start !px-6 text-2xl">
            <span className="score">
              {body.length - INITIAL_BODY_LENGTH - 1} / {maxScore}
            </span>
          </div>
        )}

        <div id="snake-grid" className="relative" style={{ width: grid.x * grid.pixel, height: grid.y * grid.pixel }}>
          {body.map(({ x, y }, i) => (
            <Ball
              key={i}
              id={'snake-body-' + i}
              point={{ x, y }}
              pixel={grid.pixel}
              brightness={Math.max(50, 100 - i * 5)}
            />
          ))}
          <Ball id="apple" className="apple" point={apple} pixel={grid.pixel} />
        </div>
      </div>
    </div>
  )
}

function Ball({
  id,
  point,
  pixel,
  className = '',
  brightness = 100,
}: {
  id: string
  point: Point
  pixel: number
  className?: string
  brightness?: number
}) {
  return (
    <div
      id={id}
      className={`ball ${className}`}
      style={{
        left: point.x * pixel,
        top: point.y * pixel,
        width: pixel,
        height: pixel,
        filter: brightness === 100 ? undefined : `brightness(${brightness}%)`,
      }}
    />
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
