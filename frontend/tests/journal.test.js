import assert from 'node:assert/strict'
import test from 'node:test'
import {todayIn,readEntry} from '../src/pages/app/journalDate.js'
test('review day follows the original timezone, including after simulated midnight',()=>{
  assert.equal(todayIn('Asia/Kolkata',new Date('2026-12-27T18:29:00Z')),'2026-12-27')
  assert.equal(todayIn('Asia/Kolkata',new Date('2026-12-27T18:31:00Z')),'2026-12-28')
  assert.equal(todayIn('America/New_York',new Date('2026-12-27T18:31:00Z')),'2026-12-27')
  assert.equal(readEntry('journal-v1:{'),null)
})
