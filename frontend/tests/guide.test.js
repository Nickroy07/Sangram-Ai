import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { appendText, inputBytes, readAttachment, checkDraft } from '../src/pages/app/fileText.js'
import { openingComparison } from '../src/components/comparisonData.js'

test('Text attachments are decoded locally and append without replacing the draft', async () => {
  for (const ext of ['txt','MD','csv','json']) {
    const text = await readAttachment(new File([' मराठी\r\nनमस्ते '], 'file.' + ext))
    assert.equal(text, 'मराठी\nनमस्ते')
    assert.equal(appendText('Draft',text), 'Draft\nमराठी\nनमस्ते')
    assert.equal(checkDraft('context','', 'Good question',text,true), '')
  }
})
test('File validation rejects unsupported, empty, invalid UTF-8, binary and oversize input', async () => {
  for (const file of [new File(['1'], 'run.exe'),new File([], 'empty.txt'),
    new File([new Uint8Array([255])], 'bad.csv'),new File(['ok\0bad'], 'data.md'),
    new File(['x'.repeat(80001)],'huge.txt'),{size:2097153}]) {
    await assert.rejects(readAttachment(file))
  }
})
test('Questions and context must fit the existing joint byte limit including separator', () => {
  assert.equal(inputBytes('  अ ', 'abc'),6)
  assert.match(checkDraft('question','x'.repeat(998),'','xx',true), /1000-character/)
  assert.match(checkDraft('context','','good question','अ'.repeat(600),true),/bytes/)
  assert.equal(checkDraft('question','a'.repeat(997),'b'.repeat(600),'xy',true),'')
  assert.match(checkDraft('context','','','   ',true), /Choose/)
})
test('Comparison uses the real two openings in speaker order and final synthesis only', () => {
  const b={status:'completed',messages:[{round:1,speaker:'B',text:'two',modelName:'B'},
    {round:3,speaker:'A',text:'later'}, {round:1,speaker:'A',text:'one',modelName:'A'}],finalAnswer:'final'}
  assert.deepEqual(openingComparison(b).map(r=>r[1]),['one','two','final'])
  assert.equal(openingComparison({...b,status:'running'}),null)
  assert.equal(openingComparison({...b,messages:b.messages.slice(0,2)}),null)
})
test('Hero loops silently, profile metadata and visible LinkedIn destinations match', async () => {
  const video=await readFile(new URL('../src/components/StudioHeroMotion.jsx',import.meta.url),'utf8')
  assert.match(video,/muted autoPlay loop playsInline/)
  assert.doesNotMatch(video,/<button/)
  const profile=await readFile(new URL('../public/nikhil-mahale.html',import.meta.url),'utf8')
  const urls=profile.match(/https:\/\/www\.linkedin\.com\/in\/[^"]+/g)
  assert.equal(urls.length,2)
  assert.equal(urls[0],urls[1])
  assert.equal(urls[0], 'https://www.linkedin.com/in/nikhil-chandrakant-mahale-189168307')
  const about=await readFile(new URL('../src/pages/public/AboutPage.jsx',import.meta.url),'utf8')
  assert.ok(about.includes(urls[0]))
})
