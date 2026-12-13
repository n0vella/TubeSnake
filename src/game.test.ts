import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  advance,
  createSnake,
  enqueueTurn,
  intervalFor,
  INITIAL_BODY_LENGTH,
  INTERVAL,
  BOOST_INTERVAL,
  BOOST_DELAY,
  MAX_QUEUED_TURNS,
} from './game.ts'

const grid = { x: 10, y: 10 }
const far = { x: 0, y: 0 }

test('snake starts in the middle with the initial length', () => {
  const body = createSnake(grid)
  assert.equal(body.length, INITIAL_BODY_LENGTH + 1)
  assert.deepEqual(body[0], { x: 5, y: 5 })
})

test('enqueueTurn ignores reversal and duplicate of current direction', () => {
  assert.deepEqual(enqueueTurn([], 'down', 'up'), [])
  assert.deepEqual(enqueueTurn([], 'down', 'down'), [])
})

test('enqueueTurn accepts perpendicular turn and buffers tight U-turn', () => {
  assert.deepEqual(enqueueTurn([], 'down', 'left'), ['left'])
  assert.deepEqual(enqueueTurn(['left'], 'down', 'up'), ['left', 'up'])
})

test('enqueueTurn ignores reversal or duplicate of queued direction and caps at MAX_QUEUED_TURNS', () => {
  assert.equal(MAX_QUEUED_TURNS, 2)
  assert.deepEqual(enqueueTurn(['left'], 'down', 'right'), ['left'])
  assert.deepEqual(enqueueTurn(['left'], 'down', 'left'), ['left'])
  assert.deepEqual(enqueueTurn(['left', 'up'], 'down', 'right'), ['left', 'up'])
})

test('moving keeps the length and shifts the head', () => {
  const { body, outcome } = advance(createSnake(grid), 'right', far, grid)
  assert.equal(outcome, 'moved')
  assert.equal(body.length, INITIAL_BODY_LENGTH + 1)
  assert.deepEqual(body[0], { x: 6, y: 5 })
})

test('eating the apple grows the snake by one', () => {
  const { body, outcome } = advance(createSnake(grid), 'right', { x: 6, y: 5 }, grid)
  assert.equal(outcome, 'ate')
  assert.equal(body.length, INITIAL_BODY_LENGTH + 2)
})

test('leaving the grid crashes', () => {
  const body = [{ x: 9, y: 5 }, { x: 8, y: 5 }]
  assert.equal(advance(body, 'right', far, grid).outcome, 'crashed')
})

test('biting itself crashes', () => {
  const body = [
    { x: 5, y: 5 }, { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 4, y: 5 }, { x: 4, y: 4 },
  ]
  assert.equal(advance(body, 'left', far, grid).outcome, 'crashed')
})

test('holding the direction speeds the snake up only after the delay', () => {
  assert.equal(intervalFor(0), INTERVAL)
  assert.equal(intervalFor(BOOST_DELAY - 1), INTERVAL)
  assert.equal(intervalFor(BOOST_DELAY), BOOST_INTERVAL)
  assert.ok(BOOST_INTERVAL < INTERVAL)
})
