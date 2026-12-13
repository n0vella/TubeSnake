import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appleScale, shade } from './render.ts'

test('shade darkens a hex colour', () => {
  assert.equal(shade('#ff8000', 1), 'rgb(255,128,0)')
  assert.equal(shade('#ff8000', 0.5), 'rgb(128,64,0)')
})

test('apple pulses from 1 up to 1.3 and back each second', () => {
  assert.equal(appleScale(0), 1)
  assert.ok(Math.abs(appleScale(400) - 1.3) < 1e-9)
  assert.ok(Math.abs(appleScale(1000) - 1) < 1e-9)
})
