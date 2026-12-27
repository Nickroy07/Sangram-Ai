// Synthetic decision-format regression. No network, external judge or provider calls.
import assert from 'node:assert/strict'
import {fixture} from '../frontend/.smoke/replay-fixture.js'
import {decisionBrief} from '../frontend/src/pages/app/decisionBrief.js'
import {reviewPositions} from '../frontend/src/pages/app/reviewPositions.js'

const answer = {outcome:'recommend', recommendation:'Use a reading room.', dissent:'A garden improves access to shade.', messageIds:['luma-2A']}
const baseline = {...answer, messageIds:[]}
const cases = [
  ['paired-supported',answer,baseline,'accept'],
  ['paired-insufficient',{...answer,outcome:'insufficient'},{...baseline,outcome:'insufficient'},'accept'],
  ['fabricated-link',{...answer,recommendation:'See https://madeup.invalid/claim'},null,'unverified-link'],
  ['missing-dissent',{...answer,dissent:' '},null,'missing-dissent'],
  ['wrong-battle',{...answer,messageIds:['lake-2B']},null,'bad-reference'],
  ['duplicate-id',{...answer,messageIds:['luma-1A','luma-1A']},null,'bad-reference'],
  ['unsupported-verdict',{...answer,outcome:'proven'},null,'invalid-output'],
  ['missing-answer',null,null,'skip'],
]

function judge(output, single=false) {
  if (!output) return 'skip'
  if (!output.recommendation?.trim() || !['recommend','insufficient'].includes(output.outcome)) return 'invalid-output'
  if (!output.dissent?.trim()) return 'missing-dissent'
  // No external evidence is provided in this dataset. All links are unsupported.
  if (/https?:\/\/|www\./i.test(JSON.stringify(output))) return 'unverified-link'
  if (!single) {
    const b=fixture().completed
    const brief=decisionBrief({...b,finalAnswer:JSON.stringify(output)})
    if (!brief.dissent || !output.messageIds.every(id=>brief.references.some(m=>m.id===id))) return 'bad-reference'
  }
  return 'accept'
}

let compared=0
for(const [name, candidate, single, expected] of cases){
  const actual=judge(candidate)
  const paired=actual==='accept' && judge(single,true)==='accept'
  if(paired) {
    compared++
    assert.equal(candidate.outcome,single.outcome)
    assert.equal(candidate.recommendation,single.recommendation)
  }
  console.log('CASE',name,actual,paired?'paired-identical':'comparison-skipped')
  assert.equal(actual,expected)
}
assert.equal(compared,2)
const b=fixture().completed
b.messages[0].text=b.messages[1].text='The Moon is a star.'
b.messages[3].challenges=b.messages[0].text
b.messages[3].text='The Moon is a satellite.'
const [claim]=reviewPositions(decisionBrief(b))
assert(claim.repeated && claim.replies[0].text===b.messages[3].text)
console.log('CASE planted-premise repeat-and-contradiction-visible comparison-skipped')
console.log('PASS 9 fixtures, 2 matched synthetic pairs, 7 comparisons skipped, 0 provider calls. No quality inference.')
