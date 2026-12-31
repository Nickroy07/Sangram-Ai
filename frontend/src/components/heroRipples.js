// The original loop stays visible underneath. A transparent WebGL layer refracts
// the passing wave crests. The independent spring particles also work without GL.
const vertex = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0., 1.); }`
const fragment = `
precision highp float;
uniform sampler2D movie;
uniform vec2 size, pixels;
uniform vec4 crop, pulses[5];
uniform vec3 pointer;
void main() {
  vec2 p = vec2(gl_FragCoord.x, pixels.y - gl_FragCoord.y) * size / pixels;
  vec2 v = p - pointer.xy;
  float push = pointer.z * exp(-dot(v, v) / 9400.);
  vec2 shift = v * push * .57;
  float light = 0.;
  float opacity = push * 1.6;
  for (int i=0; i<5; i++) {
    vec4 wave = pulses[i];
    if (wave.w < .001) continue;
    vec2 delta = p - wave.xy;
    float r = length(delta);
    float d = r - wave.z;
    if (abs(d) > 105.) continue;
    float envelope = wave.w * exp(-d*d/2400.) * smoothstep(0., 26., r);
    float phase = d * .095;
    shift += delta / max(r, 1.) * (sin(phase) * 16. * envelope);
    light += envelope * (.26 + .74 * cos(phase));
    opacity += envelope * 2.4;
  }
  if (opacity < .002) discard;
  vec2 uv = (p - shift) / size * crop.xy + crop.zw;
  vec3 col = texture2D(movie, uv).rgb;
  col += vec3(.14,.085,.26) * light + col.bgr * .45 * light;
  gl_FragColor = vec4(col, min(opacity, 1.));
}`

function makeLens(canvas, video) {
  const gl = canvas.getContext('webgl', { alpha:true, premultipliedAlpha:false,
    antialias:false, depth:false, powerPreference:'low-power' })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [kind, code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(kind)
    gl.shaderSource(shader,code)
    gl.compileShader(shader)
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program,'position')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,texture)
  for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  const loc = name => gl.getUniformLocation(program,name)
  const size = loc('size'), pixels = loc('pixels'), crop = loc('crop')
  const waves = loc('pulses[0]'), cursor = loc('pointer')
  const data = new Float32Array(20)
  let lastFrame = -1
  return {
    draw(w,h,events,mouse,align) {
      if (gl.isContextLost() || video.readyState < 2 || !video.videoWidth) return false
      gl.viewport(0,0,canvas.width,canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT)
      if (lastFrame !== video.currentTime) {
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video)
        lastFrame = video.currentTime
      }
      // Match object-fit:cover and object-position, including narrow phone screens.
      const scale = Math.max(w/video.videoWidth,h/video.videoHeight)
      const x = w/(video.videoWidth*scale), y = h/(video.videoHeight*scale)
      gl.uniform4f(crop,x,y,(1-x)*align,(1-y)*.5)
      gl.uniform2f(size,w,h)
      gl.uniform2f(pixels,canvas.width,canvas.height)
      gl.uniform3f(cursor,mouse.x,mouse.y,mouse.power)
      data.fill(0)
      events.forEach((e,i) => data.set([e.x,e.y,e.radius,e.strength],i*4))
      gl.uniform4fv(waves,data)
      gl.drawArrays(gl.TRIANGLES,0,3)
      return true
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteTexture(texture)
      gl.deleteProgram(program)
    }
  }
}

export function attachRipples(layer) {
  const hero = layer.parentElement
  const video = layer.querySelector('video')
  const water = layer.querySelector('.sg-refraction')
  const stars = layer.querySelector('.sg-glitter')
  if (!hero || !video || !stars || !water) return
  const ctx = stars.getContext('2d')
  if (!ctx) return
  const mouse = { x:-500, y:-500, power:0, inside:false }
  let w,h,align,points,frame=0,previous=0,visible=true,lens,attempted=false
  let pulses=[]
  const glows = ['#9684ff','#6baaff','#e38cfa'].map(color => {
    const sprite = document.createElement('canvas')
    sprite.width = sprite.height = 64
    const c = sprite.getContext('2d')
    const halo = c.createRadialGradient(32,32,0,32,32,32)
    halo.addColorStop(0,'white')
    halo.addColorStop(.1,'#f3efff')
    halo.addColorStop(.19,color)
    halo.addColorStop(.42,color+'55')
    halo.addColorStop(1,color+'00')
    c.fillStyle=halo
    c.fillRect(0,0,64,64)
    return sprite
  })

  function resize() {
    const box = layer.getBoundingClientRect()
    w = Math.max(1,box.width)
    h = Math.max(1,box.height)
    align = parseFloat(getComputedStyle(video).objectPosition)/100 || .55
    const ratio = Math.min(1.65,window.devicePixelRatio || 1,Math.sqrt(2000000/(w*h)))
    for (const canvas of [water,stars]) {
      const density = canvas === water ? Math.min(1,ratio) : ratio
      canvas.width = Math.round(w*density)
      canvas.height = Math.round(h*density)
    }
    ctx.setTransform(stars.width/w,0,0,stars.height/h,0,0)
    ctx.globalCompositeOperation = 'lighter'
    pulses = []
    points = Array.from({length:Math.round(Math.min(540,w*h/2300))},(_,i) => ({
      x:Math.random()*w, y:Math.random()*h, z:.2+Math.random()*.8,
      phase:Math.random()*6.28, dx:0,dy:0,vx:0,vy:0, sprite:glows[i%3]
    }))
  }

  function animate(now) {
    frame=0
    const dt = Math.min(.035,Math.max(.001,(now-previous)/1000))
    previous=now
    mouse.power += ((mouse.inside ? 1 : 0)-mouse.power)*(1-Math.exp(-9*dt))
    pulses = pulses.filter(e => now-e.start < 1450)
    for (const e of pulses) {
      const age = (now-e.start)/1450
      e.radius = 310*age
      e.strength = e.force*(1-age)**2
    }
    const active = pulses.length > 0 || mouse.power > .012
    let refracted=false
    if (active && video.readyState >= 2) {
      try {
        if (!attempted) {
          attempted=true
          lens=makeLens(water,video)
        }
        if (lens) refracted = lens.draw(w,h,pulses,mouse,align)
      } catch {
        // Some decoders allow playback but cannot supply a WebGL texture.
        lens?.dispose()
        lens=null
      }
    }
    water.style.visibility = refracted ? 'visible' : 'hidden'
    ctx.clearRect(0,0,w,h)
    if (!refracted) {
      for (const e of pulses) {
        const r = e.radius+1
        const glow = ctx.createRadialGradient(e.x,e.y,Math.max(0,r-35),e.x,e.y,r+35)
        glow.addColorStop(0,'#7330de00')
        glow.addColorStop(.5,'#ad79ff60')
        glow.addColorStop(1,'#5823bd00')
        ctx.globalAlpha = Math.min(1,e.strength)
        ctx.fillStyle=glow
        ctx.fillRect(e.x-r-35,e.y-r-35,2*r+70,2*r+70)
      }
    }
    const t=now*.001
    for (const p of points) {
      const x=p.x+Math.sin(t*.36+p.phase)*11*p.z
      const y=p.y+Math.sin(t*.65+p.phase+x*.007)*15*p.z
      const dx=x-mouse.x, dy=y-mouse.y
      const distance=Math.hypot(dx,dy) || 1
      const near=Math.max(0,1-distance/175)*mouse.power
      let fx=dx/distance*near*105, fy=dy/distance*near*105, glow=near
      for (const e of pulses) {
        const a=x-e.x,b=y-e.y,r=Math.hypot(a,b)||1
        const crest=Math.max(0,1-Math.abs(r-e.radius)/48)*e.strength
        fx+=a/r*crest*50
        fy+=b/r*crest*50
        glow+=crest
      }
      // Damped springs preserve each speck's depth and return it to its orbit.
      const damping=Math.exp(-9*dt)
      p.vx=(p.vx+(fx*p.z-p.dx)*135*dt)*damping
      p.vy=(p.vy+(fy*p.z-p.dy)*135*dt)*damping
      p.dx+=p.vx*dt
      p.dy+=p.vy*dt
      const flicker=.57+.43*Math.sin(t*(.8+p.z)+p.phase)
      const radius=(1.4+5*p.z*p.z)*(1+Math.min(glow,1)*.9)
      ctx.globalAlpha=Math.min(1,(.12+.65*p.z)*flicker*(.58+glow*2))
      ctx.drawImage(p.sprite,x+p.dx-radius,y+p.dy-radius,radius*2,radius*2)
    }
    if (visible && !document.hidden) frame=requestAnimationFrame(animate)
  }

  function pointer(event) {
    const box=layer.getBoundingClientRect()
    mouse.x=event.clientX-box.left
    mouse.y=event.clientY-box.top
    mouse.inside=true
    const now=performance.now(), last=pulses.at(-1)
    const press=event.type==='pointerdown'
    if (press || !last || (now-last.start>155 && Math.hypot(mouse.x-last.x,mouse.y-last.y)>36)) {
      pulses.push({x:mouse.x,y:mouse.y,start:now,force:press ? 1.4 : .91})
      if (pulses.length>5) pulses.shift()
    }
  }
  function leave() { mouse.inside=false }
  function sync() {
    if (!visible || document.hidden) {
      leave()
      cancelAnimationFrame(frame)
      frame=0
      video.pause()
    } else {
      if (video.paused) video.play().catch(() => {})
      if (!frame) frame=requestAnimationFrame(animate)
    }
  }
  function release(e) { if (e.pointerType !== 'mouse') leave() }
  const listeners={ pointermove:pointer, pointerdown:pointer, pointerenter:pointer,
    pointerleave:leave, pointercancel:leave, pointerup:release }
  for (const [type,handler] of Object.entries(listeners)) hero.addEventListener(type,handler,{passive:true})
  const sizeObserver=new ResizeObserver(resize)
  // The sticky navigation covers the last strip of the hero at #examples.
  const viewObserver=new IntersectionObserver(([entry]) => {
    visible=entry.isIntersecting
    sync()
  }, {rootMargin:'-76px 0px 0px'})
  sizeObserver.observe(layer)
  viewObserver.observe(hero)
  document.addEventListener('visibilitychange',sync)
  resize()
  sync()
  return () => {
    for (const [type,handler] of Object.entries(listeners)) hero.removeEventListener(type,handler)
    document.removeEventListener('visibilitychange',sync)
    sizeObserver.disconnect()
    viewObserver.disconnect()
    cancelAnimationFrame(frame)
    lens?.dispose()
  }
}
