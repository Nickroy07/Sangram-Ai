// The original video is the surface. Sample a side profile along X so each
// glitter particle and the moving texture rise and fall on the same crests.
export function waveProfile(x, y, wave) {
  const depth = (y-wave.y)/wave.height
  const u = (x-wave.x)/wave.width
  if (Math.abs(u) >= 1 || Math.abs(depth) >= 1) return 0
  const taper = (1-u*u)**2 * (1-depth*depth)**2
  const phase = u*8.2 + depth*1.7
  const swell = .37 + .48*Math.cos(phase + .63*Math.sin(wave.time*2.1))
  const roll = .26*Math.cos(phase*1.42 - wave.time*3.2)
             + .12*Math.sin(phase*2.35 + depth*2.3 - wave.time*4.7)
  return wave.amplitude * taper * (swell+roll)
}

const vertex = `
attribute vec2 source;
attribute float lift;
uniform vec2 size;
uniform vec4 crop;
uniform float height;
uniform vec2 span;
varying mediump vec2 uv;
varying mediump float crest;
varying mediump float offsetX;
void main() {
  uv = source / size * crop.xy + crop.zw;
  offsetX = (source.x - span.x) / span.y;
  crest = lift/height;
  vec2 screen = (source - vec2(0.,lift)) / size;
  gl_Position = vec4(screen.x*2.-1., 1.-screen.y*2., 0., 1.);
}`
const fragment = `
precision mediump float;
uniform sampler2D movie;
varying mediump vec2 uv;
varying mediump float crest;
varying mediump float offsetX;
void main() {
  vec3 col = texture2D(movie, uv).rgb;
  // Brighten the existing violet and blue highlights, leaving the shadows dark.
  float sparkle = smoothstep(.13, .6, col.b);
  col *= 1. + max(0.,crest) * sparkle * vec3(.46,.34,.57);
  // Blend the nearly stationary edges into the native video compositor.
  gl_FragColor = vec4(col, 1. - smoothstep(.87, 1., abs(offsetX)));
}`

// A strip of the original loop is deformed vertically. Unmoved edges meet the
// untouched video; every vertex keeps its horizontal position.
function makeSurface(canvas, video) {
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
  const cols = 96, rows = 24
  const vertices = new Float32Array((cols+1)*(rows+1)*3)
  const indices = new Uint16Array(cols*rows*6)
  let k=0
  for (let j=0;j<rows;j++) {
    for (let i=0;i<cols;i++) {
      const a=j*(cols+1)+i, b=a+cols+1
      indices.set([a,b,a+1,a+1,b,b+1],k)
      k+=6
    }
  }
  const triangles = gl.createBuffer()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW)
  for (const [name, count, offset] of [['source',2,0],['lift',1,8]]) {
    const attr = gl.getAttribLocation(program,name)
    gl.enableVertexAttribArray(attr)
    gl.vertexAttribPointer(attr,count,gl.FLOAT,false,12,offset)
  }
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,texture)
  for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  const loc = name => gl.getUniformLocation(program,name)
  const size = loc('size'), crop = loc('crop'), height = loc('height'), span = loc('span')
  let lastFrame = -1
  return {
    draw(w,h,wave,align) {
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
      gl.uniform2f(span,wave.x,wave.width)
      gl.uniform1f(height,wave.maxLift)
      let n=0
      for (let j=0;j<=rows;j++) {
        const py=h*j/rows
        // Anchor the top and bottom boundaries, even on a very short screen.
        const edge=Math.min(1,py/(h*.21),(h-py)/(h*.21))
        for (let i=0;i<=cols;i++) {
          const px=wave.x+wave.width*(2*i/cols-1)
          vertices[n++]=px
          vertices[n++]=py
          vertices[n++]=waveProfile(px,py,wave)*edge
        }
      }
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW)
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)
      return true
    },
    dispose() {
      gl.deleteBuffer(triangles)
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
  const mouse = { x:0, y:0, inside:false }
  const wave = { x:0, y:0, time:0, amplitude:0, power:0 }
  let w,h,align,points,frame=0,previous=0,visible=true,surface,attempted=false
  let fallback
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
    wave.width = Math.min(365,Math.max(155,w*.25))
    wave.height = h*.54
    wave.maxLift = Math.min(94,h*.108,w*.096)
    wave.power = 0
    wave.x = mouse.x
    wave.y = h*.42
    fallback = null
    points = Array.from({length:Math.round(Math.min(540,w*h/2300))},(_,i) => ({
      x:Math.random()*w, y:Math.random()*h, z:.2+Math.random()*.8,
      phase:Math.random()*6.28, dx:0,dy:0,vx:0,vy:0, sprite:glows[i%3]
    }))
  }

  // On machines without WebGL, draw the same side profile in thin columns.
  // Copy the frame just once instead of decoding the video per column.
  function drawFallback() {
    if (!fallback) {
      const copy=document.createElement('canvas')
      copy.width=water.width
      copy.height=water.height
      fallback=copy.getContext('2d')
    }
    const copy=fallback.canvas
    const scale=Math.max(w/video.videoWidth,h/video.videoHeight)
    const sw=w/scale, sh=h/scale
    fallback.drawImage(video,(video.videoWidth-sw)*align,(video.videoHeight-sh)/2,
      sw,sh,0,0,copy.width,copy.height)
    const left=Math.max(0,Math.floor(wave.x-wave.width))
    const right=Math.min(w,Math.ceil(wave.x+wave.width))
    ctx.save()
    ctx.globalCompositeOperation='source-over'
    for (let x=left;x<right;x+=2) {
      const offset=Math.abs(x-wave.x)/wave.width
      if (offset>=1) continue
      ctx.globalAlpha=Math.min(1,(1-offset)/.13)
      const lift=waveProfile(x,wave.y,wave)
      const middle=Math.round(wave.y-lift)
      const sx=x*copy.width/w, sy=wave.y*copy.height/h
      ctx.drawImage(copy,sx,0,2*copy.width/w,sy,x,0,2.3,middle)
      ctx.drawImage(copy,sx,sy,2*copy.width/w,copy.height-sy,x,middle,2.3,h-middle)
    }
    ctx.restore()
  }

  function animate(now) {
    frame=0
    const dt = Math.min(.035,Math.max(.001,(now-previous)/1000))
    previous=now
    wave.time+=dt
    const follow=1-Math.exp(-13*dt)
    wave.x+=(mouse.x-wave.x)*follow
    // Keep the response on the existing band of purple dots even when the
    // pointer travels into the sky above it or the shadow underneath it.
    const focus=Math.min(.62*h,Math.max(.25*h,.65*mouse.y+.35*h*.42))
    wave.y+=(focus-wave.y)*follow
    wave.power+=((mouse.inside ? 1 : 0)-wave.power)*(1-Math.exp(-(mouse.inside ? 7 : 4.5)*dt))
    wave.amplitude=wave.maxLift*wave.power
    const active=wave.power>.006
    ctx.clearRect(0,0,w,h)
    let drawn=false
    if (active && video.readyState >= 2) {
      try {
        if (!attempted) {
          attempted=true
          surface=makeSurface(water,video)
        }
        if (surface) drawn = surface.draw(w,h,wave,align)
      } catch {
        surface?.dispose()
        surface=null
      }
      if (!drawn && video.videoWidth) drawFallback()
    }
    water.style.visibility = drawn ? 'visible' : 'hidden'
    const t=now*.001
    for (const p of points) {
      const x=p.x+Math.sin(t*.36+p.phase)*11*p.z
      const y=p.y+Math.sin(t*.65+p.phase+x*.007)*15*p.z
      const lift=active ? waveProfile(x,y,wave) : 0
      const glow=Math.abs(lift)/wave.maxLift
      // Flecks ride the rising face and drift sideways a little at the crest.
      const fx=lift*.14*Math.sin(t*1.75+p.phase)
      const fy=-lift*(.62+.52*p.z)
      // Damped springs preserve each speck's depth and return it to its orbit.
      const damping=Math.exp(-12*dt)
      p.vx=(p.vx+(fx-p.dx)*165*dt)*damping
      p.vy=(p.vy+(fy-p.dy)*165*dt)*damping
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
    if (wave.power<.01) {
      wave.x=mouse.x
      wave.y=Math.max(.25*h,Math.min(.62*h,mouse.y))
    }
    mouse.inside=true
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
    surface?.dispose()
  }
}
