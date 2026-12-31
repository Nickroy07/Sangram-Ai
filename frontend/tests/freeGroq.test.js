import test from 'node:test'
import assert from 'node:assert/strict'
import { freePair, chooseModel, initialOrder } from '../src/pages/app/arenaPolicy.js'

test('Groq preview rejects incomplete, repeated or mismatched route IDs', () => {
  const a = { provider: 'Groq', id: 'oss120', apiModel: 'openai/gpt-oss-120b', is_available: true }
  const b = { ...a, id: 'oss20', apiModel: 'openai/gpt-oss-20b' }
  assert.deepEqual(freePair([b, a]), [a, b])
  for (const list of [[a], [a,a], [a,b,b], [a,{...b,is_available:false}], [a,{...b,apiModel:'other'}]]) {
    assert.deepEqual(freePair(list), [])
  }
})

test('Every ordered pair works from the catalog, deep links and either arena selector', () => {
  const list = [
    ['oss120','openai/gpt-oss-120b'], ['oss20','openai/gpt-oss-20b'], ['qwen27','qwen/qwen3.8-27b']
  ].map(([id, apiModel]) => ({ id, apiModel, provider:'Groq', is_available:true }))
  const [a,b,q] = list
  const models = freePair([q,b,a])
  assert.deepEqual(models,list)
  assert.deepEqual(initialOrder(models),[a.id,b.id])
  assert.deepEqual(initialOrder(models,[q.id]),[q.id,a.id])
  assert.deepEqual(initialOrder(models,[],[b.id,q.id]),[b.id,q.id])
  for (const first of models) for (const second of models) {
    if (first === second) continue
    const ids = [first.id,second.id]
    assert.deepEqual(initialOrder(models,ids),ids)
    const picked = chooseModel(initialOrder(models),0,first.id,models)
    assert.deepEqual(chooseModel(picked,1,second.id,models),ids)
    assert.deepEqual(chooseModel(ids,1,first.id,models),[second.id,first.id])
    assert.deepEqual(chooseModel(ids,0,'unknown',models),ids)
  }
  assert.deepEqual(freePair([a,b,{...q,is_available:false}]),[a,b])
  assert.deepEqual(freePair([a,b,{...q,apiModel:'qwen/other'}]),[])
  assert.deepEqual(freePair([a,b,{...q,provider:'other'}]),[])
  assert.deepEqual(freePair([a,b,{...q,id:'unapproved'}]),[])
  assert.deepEqual(freePair([a,b,q,q]),[])
})
