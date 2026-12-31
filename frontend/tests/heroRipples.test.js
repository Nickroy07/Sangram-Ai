import test from 'node:test'
import assert from 'node:assert/strict'
import { waveProfile } from '../src/components/heroRipples.js'

const wave = { x: 600, y: 300, width: 300, height: 400, amplitude: 80, time: 0 }

test('a side-on crest has troughs across the screen, not concentric rings', () => {
  const { x, y } = wave
  assert.ok(waveProfile(x, y, wave) > 0)
  assert.ok(waveProfile(x - 115, y, wave) < 0)
  assert.ok(waveProfile(x + 115, y, wave) < 0)
  assert.ok(waveProfile(x, y + 115, wave) > 0)
  assert.ok(waveProfile(x, y - 115, wave) > 0)
})

test('the crest rolls while hovering and follows the pointer', () => {
  const { x, y } = wave
  const heights = Array.from({ length: 60 }, (_, i) =>
    waveProfile(x, y, { ...wave, time: i / 10 }))
  assert.ok(Math.min(...heights) > 0)
  assert.ok(Math.max(...heights) - Math.min(...heights) > wave.amplitude / 2)
  const moved = { ...wave, x: x + 400 }
  assert.equal(waveProfile(x, y, moved), 0)
  assert.equal(waveProfile(moved.x, y, moved), heights[0])
})

test('the original surface is unchanged at the edges and at rest', () => {
  const { x, y, width, height } = wave
  for (const sign of [-1, 1]) {
    assert.equal(waveProfile(x + sign * width, y, wave), 0)
    assert.equal(waveProfile(x, y + sign * height, wave), 0)
  }
  assert.equal(waveProfile(x, y, { ...wave, amplitude: 0 }), 0)
})
