import React,{useEffect,useRef,useState} from 'react'
import {Link,createSearchParams} from 'react-router-dom'
import {BattleLink,Arrow,founderUrl} from '../../layouts/PublicLayout'
import {catalogApi} from '../../services/api'
import {freePair,chooseModel,initialOrder} from '../app/arenaPolicy'
import {ArenaStudio} from '../../components/ArenaStudio'

const features=[
  ['Multi-model AI battles','Give two models the same question and read their independent opening arguments.'],
  ['Four-round debate','Follow each challenge, rebuttal and revision through to the final positions.'],
  ['Different reasoning perspectives','Ask one speaker to weigh the evidence and the other to look for creative alternatives.'],
  ['Intelligent synthesis','Speaker A reviews both arguments and writes a single recommendation with the trade-offs.'],
  ['Document and file context','Import an excerpt from a PDF, TXT, Markdown, CSV or JSON file. Review it before you share it.'],
  ['Private battle history','Return to any round, compare the original answers and copy the recommendation.']
]
const rounds=[
  ['Opening arguments','A small team can test demand quickly. Outside funding could buy time to build.'],
  ['Cross-examination','What would investors fund before the team can show that customers will pay?'],
  ['Rebuttal','A working prototype and three paying pilots would give investors something concrete to evaluate.'],
  ['Final positions','Start small if the prototype is inexpensive. Consider raising first if the test needs significant capital.']
]
function change(node,props){
  const root=node.closest('.cx-site')
  if(root){Object.assign(root.dataset,props);root.dispatchEvent(new Event('sky-change'))}
}
function Art({kind,extra=''}){
  return <div aria-hidden="true" className={'cx-art '+extra} data-shape={kind}>
    {kind==='mark'?<img width="160" height="160" src="/favicon.png" alt=""/>:<><i/><i/></>}
  </div>
}
function Hero(){
  return <>
    <section id="home" className="cx-hero" data-chapter="home" aria-label="Sangram AI">
      <div className="cx-title">
        <h1 aria-label="Two minds. One arena."><span><em>Two</em> <b>Minds<span>.</span></b></span>{' '}
        <span><em>One</em> <b>Arena<span>.</span></b></span></h1>
      </div>
      <Art kind="pair"/>
      <div className="cx-copy">
        <p>One question. Two independent AI minds. Watch them challenge each other and discover what survives the debate.</p>
        <BattleLink/>
      </div>
      <div className="cx-edge">
        <div className="cx-counter">01 <i/> <span>07</span></div>
        <a href="#union" aria-label="Explore the experience">Scroll to explore <Arrow down/></a>
      </div>
    </section>
    <div className="cx-union" id="union">
      <span className="cx-caption">Two perspectives</span>
      <Art kind="mark"/>
      <span className="cx-caption">One synthesis</span>
    </div>
  </>
}
function Features(){
  const [selected,pick]=useState(0)
  function activate(e,i){pick(i);change(e.currentTarget,{feature:i+1})}
  return <section id="features" className="cx-slide cx-features" data-chapter="features">
    <Art kind="brain"/>
    <div>
      <div className="cx-caption">02 / Features</div>
      <h2 className="cx-head" data-cx-reveal>Intelligence<br/><em>through</em><br/>disagreement.</h2>
      <div className="cx-list">{features.map(([title,body],i)=>
        <div key={title} data-cx-reveal>
          <button type="button" aria-expanded={i===selected} aria-controls={'point-'+i}
            onFocus={e=>activate(e,i)} onClick={e=>activate(e,i)}
            onPointerEnter={e=>{if(e.pointerType==='mouse')activate(e,i)}}>
            <span>0{i+1}</span>{title}<i aria-hidden="true">{i===selected?'−':'+'}</i>
          </button>
          <p id={'point-'+i} hidden={selected!==i}>{body}</p>
        </div>
      )}</div>
      <Link className="cx-text" to="/features">Explore features <Arrow/></Link>
    </div>
  </section>
}
function Walkthrough(){
  const [round,index]=useState(0)
  const ref=useRef(null)
  useEffect(()=>{
    const el=ref.current
    function update(){
      const r=el.getBoundingClientRect()
      if(r.bottom<0||r.top>innerHeight)return
      const stage=el.firstElementChild
      const fixed=getComputedStyle(stage).position==='sticky'
      const distance=r.height-stage.offsetHeight
      const progress=fixed&&distance>0?(parseFloat(getComputedStyle(stage).top)-r.top)/distance:(innerHeight*.52-r.top)/r.height
      const next=Math.max(0,Math.min(3,Math.floor(progress*4)))
      index(next)
      change(el,{round:next+1})
    }
    update()
    window.addEventListener('scroll',update,{passive:true})
    return ()=>window.removeEventListener('scroll',update)
  },[])
  return <section id="how-it-works" data-chapter="how-it-works" className="cx-how">
    <div className="cx-how-title"><div className="cx-caption">03 / Illustrative debate</div>
      <h2 className="cx-head" data-cx-reveal>How it works</h2>
      <p>A sample exchange. No live AI requests.</p></div>
    <article className="cx-question">
      <Art kind="ring"/>
      <div data-cx-reveal><h3 className="cx-caption">01 / Ask a question</h3>
        <p>Should I build my startup with a small team or raise investment first?</p></div>
    </article>
    <article className="cx-choose">
      <h3 className="cx-caption">02 / Choose your minds</h3>
      <Art kind="duel"/>
      <div className="cx-duel-names" data-cx-reveal><b>GPT-OSS 120B</b><span>VS</span><b>Qwen3.8 27B</b></div>
    </article>
    <article className="cx-rounds" ref={ref}>
      <div className="cx-round-stage">
        <h3 className="cx-caption">03 / Watch them debate</h3>
        <Art kind="exchange"/>
        <div className="cx-round-tabs">{rounds.map(([title],i)=>
          <button key={title} type="button" onClick={e=>{index(i);change(e.currentTarget,{round:i+1})}}
            aria-pressed={round===i}><small>0{i+1}</small>{title}</button>)}</div>
        <p>{rounds[round][1]}</p>
      </div>
    </article>
    <article className="cx-result cx-slide">
      <Art kind="core"/>
      <div data-cx-reveal>
        <h3 className="cx-caption">04 / Receive the synthesis</h3>
        <blockquote>Build a small prototype first.</blockquote>
        <p>Find three paying customers before you raise. If a meaningful test requires expensive equipment, look for a funding partner earlier.</p>
        <BattleLink>Experience a real battle</BattleLink>
      </div>
    </article>
    <details id="more-examples" className="cx-more">
      <summary>Explore more sample debates</summary><ArenaStudio/>
    </details>
  </section>
}
function Models(){
  const [models,load]=useState(null)
  const [error,fail]=useState(false)
  const [attempt,retry]=useState(0)
  const [pair,pick]=useState([])
  const ref=useRef(null)
  useEffect(()=>{
    let current=true
    fail(false)
    catalogApi.models().then(items=>{if(current)load(items)}).catch(()=>{if(current)fail(true)})
    return ()=>{current=false}
  },[attempt])
  const available=freePair(models)
  const order=initialOrder(available,pair)
  const name=id=>models.find(m=>m.id===id)?.name
  function select(i,id){
    const next=chooseModel(order,i,id,available)
    pick(next)
    const slot=id=>models.findIndex(m=>m.id===id)-1
    change(ref.current,{a:slot(next[0]),b:slot(next[1]),duel:'yes'})
  }
  function hover(index){change(ref.current,{highlight:index})}
  return <section id="models" ref={ref} className="cx-models" data-chapter="models">
    <div className="cx-caption">04 / Live model catalog</div>
    <h2 className="cx-head" data-cx-reveal>Choose your <em>challenger.</em></h2>
    <p>Pick two speakers. Speaker A also writes the final recommendation.</p>
    <div className="cx-lineup" onPointerLeave={()=>hover(9)} onPointerMove={e=>{
        if(e.pointerType!=='mouse'||pair.length||models?.length!==3)return
        const box=e.currentTarget.getBoundingClientRect()
        hover(Math.min(2,Math.floor(3*(e.clientX-box.left)/box.width))-1)
      }}>
      <Art kind="models"/>
      {pair.length===2&&<span aria-hidden="true">VS</span>}
    </div>
    {error?<button className="cx-text" onClick={()=>retry(n=>n+1)}>Catalog unavailable. Retry</button>:
     !models?<p role="status">Loading available models…</p>:<>
      <div className="cx-model-list">{models.map((model,index)=>
        <article key={model.id} onPointerEnter={()=>hover(index-1)} onPointerLeave={()=>hover(9)}
          onFocus={()=>hover(index-1)} onBlur={()=>hover(9)}>
          <div className="cx-caption">{model.provider} · {model.is_available?'Available':'Unavailable'}</div>
          <h3>{model.name}</h3><p>{model.desc}</p>
          <div className="cx-slots">{['A','B'].map((slot,i)=>
            <button type="button" key={slot} disabled={!available.includes(model)}
              aria-pressed={order[i]===model.id} aria-label={model.name+' as speaker '+slot}
              onClick={()=>select(i,model.id)}>{order[i]===model.id?'✓ ':''}Speaker {slot}</button>)}
          </div>
        </article>
      )}</div>
      {order.length===2?<div className="cx-selected"><span aria-live="polite">{name(order[0])} <em>vs</em> {name(order[1])}</span>
        <BattleLink to={'/app/arena/new?'+createSearchParams({m1:order[0],m2:order[1]})}>Enter the arena</BattleLink>
      </div>:<p role="status">Battles require two available models.</p>}
    </>}
    <div className="cx-model-links">
      <Link className="cx-text" to="/models">Model details <Arrow/></Link>
      <Link className="cx-text" to="/app/arena/new?mode=device">Try on-device models <Arrow/></Link>
    </div>
  </section>
}
function Study(){
  const ref=useRef(null)
  useEffect(()=>{
    const el=ref.current
    const numbers=el.querySelectorAll('[data-value]')
    let id
    const obs=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting)return
      obs.disconnect()
      const start=performance.now()
      function count(now){
        const t=el.closest('.cx-still')?1:Math.min(1,Math.max(0,(now-start)/1120))
        const k=1-(1-t)**3
        change(el,{chart:k})
        numbers.forEach(num=>num.textContent=Math.round(+num.dataset.value*k))
        if(t<1)id=requestAnimationFrame(count)
      }
      id=requestAnimationFrame(count)
    },{threshold:.42})
    obs.observe(el)
    return ()=>{obs.disconnect();cancelAnimationFrame(id)}
  },[])
  return <section className="cx-study cx-slide" id="research" data-chapter="research">
    <div>
      <div className="cx-caption">05 / Published research</div>
      <h2 className="cx-head" data-cx-reveal>What changes<br/><em>when AI</em><br/>challenges AI?</h2>
      <p>On 20 GSM8K math problems, ChatGPT and Bard solved three more together than the stronger model solved alone.</p>
      <p>Du et al. tested each model independently, then let them debate the same problems. This small external study used different models from Sangram AI.</p>
      <a className="cx-text" href="https://arxiv.org/pdf/2305.14325#page=9" target="_blank" rel="noopener noreferrer">Read the study · page 9 <Arrow/></a>
    </div>
    <figure ref={ref}>
      <figcaption className="cx-caption">Correct answers out of 20</figcaption>
      <div className="cx-chart" data-shape="chart">
        {[['Bard alone',11],['ChatGPT alone',14],['Two-model debate',17]].map(([label,n])=>
          <div key={label} style={{'--bar':n*5+'%'}}>
            <span className="aw-sr">{label}, {n} out of 20</span>
            <strong aria-hidden="true"><b data-value={n}>{n}</b><small>/20</small></strong>
            <span aria-hidden="true">{label}</span>
          </div>)}
      </div>
    </figure>
  </section>
}
function About(){
  return <section id="about" data-chapter="about" className="cx-slide cx-about">
    <Art kind="globe"/>
    <div>
      <div className="cx-caption">06 / About Sangram AI</div>
      <h2 className="cx-head" data-cx-reveal>Built to<br/><em>question</em><br/>everything.</h2>
      <p>One answer can sound convincing. A second perspective can reveal what it missed.</p>
      <p>Sangram AI brings different models into one arena to challenge ideas, examine assumptions and refine recommendations.</p>
      <div className="cx-founder"><a href="/nikhil-mahale.html">Nikhil Mahale <Arrow/></a>
        <p>Founder &amp; CEO, Sangram AI</p>
        <a className="cx-text" href={founderUrl} target="_blank" rel="noopener noreferrer">LinkedIn <Arrow/></a>
        <a className="cx-text" href="https://github.com/Nickroy07" target="_blank" rel="noopener noreferrer">GitHub <Arrow/></a>
      </div>
    </div>
  </section>
}
export function HomePage(){
  const page=useRef(null)
  useEffect(()=>{
    const host=page.current
    let cancel=false,ctx
    import('../../cosmos/reveals').then(({reveal})=>{if(!cancel)ctx=reveal(host)}).catch(()=>{})
    return ()=>{cancel=true;ctx?.()}
  },[])
  return <div className="cx-story" ref={page}>
    <Hero/><Features/><Walkthrough/><Models/><Study/><About/>
    <div className="cx-orbit"><Art kind="pair"/></div>
    <section className="cx-last" id="finale" data-chapter="finale">
      <div className="cx-caption">07 / Sangram AI</div>
      <Art kind="mark"/>
      <h2 className="cx-head" data-cx-reveal>Different <em>minds.</em><br/>One arena.</h2>
      <div onPointerEnter={e=>change(e.currentTarget,{finale:'yes'})} onPointerLeave={e=>change(e.currentTarget,{finale:'no'})}>
        <BattleLink>Start your first battle</BattleLink>
      </div>
    </section>
  </div>
}
