// Every point has one identity in all scenes. Coordinates use half the stage
// width as a unit (+y down, +z toward the viewer). W encodes the light colour.
const tau = 2 * Math.PI
const { sin, cos, sqrt, pow, abs } = Math
export function randomSeed(value) {
  return () => {
    value = (Math.imul(value,1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

export function particleLimit(width, cores, memory) {
  if (width <= 740) return cores <= 4 || memory <= 3 ? 7800 : 14800
  if (cores <= 4 || memory <= 3) return 31000
  return width >= 1400 && cores >= 8 && memory >= 8 ? 94000 : 53000
}

export function sampleMark(pixels, size) {
  const coords = []
  for (let i=0;i<pixels.length;i+=4) {
    const light = pixels[i+1] * pixels[i+3] / 65025
    if (light < .16) continue
    const j = i / 4
    coords.push([(j%size+.5)/size-.5, (Math.floor(j/size)+.5)/size-.5, light])
  }
  return coords
}

export function makeTarget(kind, count, logo) {
  const random = randomSeed(2601)
  const buffer = new Float32Array(count * 4)
  for(let i=0;i<count;i++){
    const a=random()*tau, b=random(), c=random(), d=random(), e=random(), f=random()
    const g=random()+random()+random()-1.5, h=random()+random()+random()-1.5
    const side = i%2 ? 1 : -1, group = i%3-1
    let x,y,z,hue = i%2
    const v=b*2-1, radial=sqrt(1-v*v)
    if (kind === 'mark' && logo.length) {
      const p=logo[Math.floor(logo.length*d)]
      x=p[0]*2.23+.006*g
      y=p[1]*2.23+.006*h
      z=(p[2]-.5)*.22+.084*g
      hue = c<.2 ? (x>0 ? 1:0) : 2+p[2]*.93
    } else if (kind==='brain') {
      // Two lobes, folded cortex, a smaller posterior lobe and brain stem.
      const fold=1+.07*sin(14*v+3*sin(6*a))+.038*sin(17*a+9*v)
      const r=fold*(.966+.045*g)
      x=side*(.326+.31*radial*cos(a))*r
      y=v*.705*r-.105
      z=radial*sin(a)*r*.65
      x*=1.12-.38*y
      if (e<.095) {
        x=side*(.15+.15*radial*cos(a))
        y=v*.203+.45
        z=radial*sin(a)*.24-.33
      } else if (e<.13) {
        x=side*(.065+.038*g)
        y=b*.48+.4
        z=-.18-.24*b+.04*h
      }
      const tilt=x*.95+z*.31
      z=z*.95-x*.31
      x=tilt
      y+=z*.14
    } else if(kind==='chart'){
      const height=[11,14,17][group+1]/20
      x=group*2/3+cos(a)*.191*sqrt(c)
      y=.5-b*height
      z=sin(a)*.024
      hue=group===1?1:0
    } else if(kind==='models'){
      const r=(group===0?.166:.202)*(1+.075*sin(a*6+v*9)+g*.09)
      x=group*2/3+r*radial*cos(a)
      y=v*r
      z=r*radial*sin(a)
      hue=[0,1.98,1][group+1]
    } else if(kind==='globe'){
      const lon=e<.34?Math.round(a*24/tau)*tau/24:a
      const lat=e<.34?v:Math.round(v*12)/12
      const r=e>.94?1.03+.12*d:.8+.009*g
      const w=sqrt(1-lat*lat)
      x=w*r*cos(lon)
      y=lat*r
      z=w*r*sin(lon)
      hue=sin(4*x+3*y+z)+cos(8*y-2*z)>.84?1:0
    } else if(kind==='ring'){
      const r=.73+.11*g+.06*cos(a*6)
      x=cos(a)*r
      y=sin(a)*r
      z=.14*h
    } else if(kind==='core'){
      const r=.57+.16*sin(3*a+v*6)+.18*g
      x=r*radial*cos(a)
      y=v*r
      z=r*radial*sin(a)
      if(d<.37) hue=1.98
    } else if(kind==='void'){
      x=cos(a)*(.5+c*1.25)
      y=sin(a)*(.5+c*1.25)
      z=v*1.8
    } else {
      const spread=kind==='duel'?.605:.403
      const radius=kind==='duel'?.268:.395
      const tilt=kind==='duel'?0:-.305
      const band=sin(9*v+2.6*sin(a*3+v*4))*.055
      let r=radius*(1+band+.026*sin(a*8+v*17)+g*.053)
      if (e<.15) r*=pow(c,.5)
      if (e>.84) r*=1+pow(c,3)*.69
      x=radial*cos(a)*r
      y=v*r
      z=radial*sin(a)*r
      if(d<.32){
        // Tangled orbital filaments, on different inclined planes.
        const k=Math.floor(f*13)
        const t=a+v*.08
        const rx=radius*(1.04+.29*sin(k*12)+.021*g)
        x=cos(t)*rx
        y=sin(t)*rx*.38+.017*h
        z=sin(t)*rx*.86
        const rot=sin(k*3.46)*1.3
        const x1=x*cos(rot)-y*sin(rot)
        y=x*sin(rot)+y*cos(rot)
        x=x1
      }
      x+=side*spread
      if(d>.87){
        // Streams flow from one centre to the other, with a narrow crossing.
        x=v*spread*1.45
        const wave=sin(x*6+Math.floor(f*5)*.65)
        y=wave*(.036+.32*abs(x))+.043*g
        z=h*.12
        hue=x+g*.23>0?1:0
      }
      const sx=cos(tilt)*x-sin(tilt)*y
      y=sin(tilt)*x+cos(tilt)*y
      x=sx
    }
    const offset=i*4
    buffer[offset]=x
    buffer[offset+1]=y
    buffer[offset+2]=z
    buffer[offset+3]=hue
  }
  return buffer
}

export function seeds(count){
  const random=randomSeed(9073), arr=new Float32Array(count*4)
  for(let i=0;i<count;i++){
    const j=i*4
    arr[j]=random()
    arr[j+1]=random()
    arr[j+2]=random()
    arr[j+3]=i%3-1
  }
  return arr
}

// Limit links to neighbours. A bounded spatial grid avoids a quadratic search.
export function linksFor(points){
  const cells=new Map(), indices=[]
  for(let i=0;i<Math.min(4800,points.length/4);i++){
    const j=i*4
    const key=Math.floor(points[j]*13)+Math.floor(points[j+1]*13)*100+Math.floor(points[j+2]*13)*10000
    if(cells.has(key)) indices.push(cells.get(key),i)
    cells.set(key,i)
  }
  return new Uint16Array(indices)
}
