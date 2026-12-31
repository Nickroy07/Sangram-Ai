import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
gsap.registerPlugin(ScrollTrigger)
export function reveal(host){
  const mm=gsap.matchMedia()
  mm.add('(prefers-reduced-motion: no-preference)',()=>{
    if(navigator.connection?.saveData||host.closest('.cx-still'))return
    gsap.utils.toArray('[data-cx-reveal]',host).forEach(node=>{
      gsap.from(node,{
        y:28,clipPath:'inset(0 0 90% 0)',opacity:.32,duration:.78,ease:'power3.out',
        scrollTrigger:{trigger:node,start:'top 94%',once:true},clearProps:'clipPath,opacity,transform'
      })
    })
  })
  return ()=>mm.revert()
}
