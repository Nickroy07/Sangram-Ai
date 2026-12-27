import test from 'node:test'
import assert from 'node:assert/strict'
import {allPages, pageRows} from '../src/pages/app/libraryPages.js'

for (const count of [75,35]) test('Search all '+count+' records then remove the last item on a page',async()=>{
  const records=Array.from({length:count},(_,i)=>({id:String(i),status:'completed',
    title:i===count-1?'निर्णय परीक्षण':'Example '+i}))
  const rows=await allPages(async(page,size)=>({items:records.slice((page-1)*size,page*size),total:count}))
  assert.deepEqual(rows,records)
  assert.equal(pageRows(rows,'निर्णय',4).items[0].id,String(count-1))
  assert.equal(pageRows(rows,'EXAMPLE',1,'failed').total,0)
  const page=Math.ceil(count/20)
  const shortened=rows.slice(0,(page-1)*20+1)
  assert.equal(pageRows(shortened,'',page).items.length,1)
  shortened.pop()
  assert.equal(pageRows(shortened,'',page).page,page-1)
})
test('A repeated page cannot cause an infinite load',async()=>{
  await assert.rejects(allPages(async()=>({items:[{id:'one',title:'A'}],total:3})),/changed/)
})
