import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from '../.smoke/replay-fixture.js'
import {decisionBrief} from '../src/pages/app/decisionBrief.js'

test('plain answers keep both final positions with no score',()=>{
  const {completed:b}=fixture()
  const result=decisionBrief(b)
  assert.equal(result.answer,b.finalAnswer)
  assert.deepEqual(result.references.map(m=>m.id),['luma-4A','luma-4B'])
  assert.equal(result.score,undefined)
})
test('only same-debate references and complete structured answers are accepted',()=>{
  const {completed:b}=fixture()
  const result={outcome:'insufficient',recommendation:'Wait for evidence',dissent:'Costs may rise',messageIds:['luma-2A']}
  const read=fields=>decisionBrief({...b,finalAnswer:JSON.stringify({...result,...fields})})
  assert.equal(read({}).references[0].id,'luma-2A')
  assert.equal(read({}).dissent,result.dissent)
  assert.equal(read({}).outcome,'Insufficient evidence')
  for(const change of [{messageIds:['lake-1A']},{messageIds:['luma-1A','luma-1A']},{dissent:null}]){
    const brief=read(change)
    assert.equal(brief.answer,result.recommendation)
    assert.deepEqual(brief.references.map(m=>m.id),['luma-4A','luma-4B'])
  }
  assert(!decisionBrief({...b,finalAnswer:'{broken'}).answer.includes('{'))
  assert.equal(decisionBrief({...b,messages:b.messages.slice(1)}).references.length,0)
  b.messages[0].battleId='lake'
  assert.equal(decisionBrief(b).references.length,0)
})
