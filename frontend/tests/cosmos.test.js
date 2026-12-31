import assert from 'node:assert/strict'
import test from 'node:test'
import {makeTarget,linksFor,particleLimit,sampleMark} from '../src/cosmos/shapes.js'
import {locate} from '../src/cosmos/timeline.js'

test('Budget scales with screen and device capability',()=>{
  assert.equal(particleLimit(320,2,2),7800)
  assert.equal(particleLimit(430,8,8),14800)
  assert.equal(particleLimit(1280,8,8),53000)
  assert.equal(particleLimit(1920,12,8),94000)
})
test('The same particle IDs and finite targets survive every scene',()=>{
  const mark=sampleMark([0,0,0,255,0,255,0,255,255,255,255,0,0,0,0,0],2)
  assert.deepEqual(mark,[[.25,-.25,1]])
  for(const kind of ['void','pair','mark','brain','ring','duel','exchange','core','models','chart','globe']){
    const target=makeTarget(kind,1000,mark)
    assert.equal(target.length,4000)
    assert.ok(target.every(Number.isFinite))
    assert.deepEqual(makeTarget(kind,10,mark),target.slice(0,40))
    assert.ok(linksFor(target).every(index=>index<1000))
  }
})
test('Particle column heights reproduce all three research counts',()=>{
  const chart=makeTarget('chart',6000,[])
  for(const [id,total] of [11,14,17].entries()){
    let height=0
    for(let i=id;i<6000;i+=3){
      height=Math.max(height,.5-chart[i*4+1])
      assert.equal(chart[i*4+3],Number(id===2))
    }
    assert.equal(Math.round(height*20),total)
  }
})
test('Scroll progress is reversible, with a stable pinned exchange and discrete reduced motion',()=>{
  const frames=[{at:0,box:[60,400,10,10],kind:'pair'},
    {at:800,box:[50,1200,10,10],kind:'mark'},
    {at:1600,box:[50,1980,10,10],kind:'exchange'},
    {at:2000,box:[50,2380,10,10],kind:'exchange',stickyEnd:true},
    {at:2800,box:[50,3200,10,10],kind:'core'}]
  const path=[0,320,800,1600,1810,2000,2350,2800]
  const at=y=>locate(frames,y,800)
  assert.deepEqual(path.map(at),path.slice().reverse().map(at).reverse())
  assert.deepEqual(at(1600).box,at(2000).box)
  assert.deepEqual(at(1810).box,at(1600).box)
  assert.equal(at(800).from,'mark')
  assert.ok(at(320).mix>0)
  for(const y of path)assert.equal(locate(frames,y,800,true).mix,0)
})
