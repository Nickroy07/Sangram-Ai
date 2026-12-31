import { WebGLRenderer, BufferGeometry, BufferAttribute, RawShaderMaterial,
  Points, LineSegments, Scene, OrthographicCamera, AdditiveBlending } from 'three'
import { linksFor, seeds } from './shapes'

const vertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 sourcePoint, destPoint, seed;
uniform vec2 screenSize, pointer;
uniform vec4 cameraBox, motion, controls, selection;
uniform float clock, density, ratio, linePass, visibility;
varying vec3 colour;
varying float glow;
varying vec2 tail;
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 tint(float h){
  if(h>2.0) return mix(vec3(.01,.25,.46),vec3(.08,1.,.91),h-2.);
  if(h>1.5) return vec3(.76,.87,1.);
  return mix(vec3(.042,.35,1.),vec3(1.,.45,.045),h);
}
vec3 flow(vec3 p){
  return vec3(sin(4.*p.y+clock*.71)+cos(6.*p.z-clock*.57),
              sin(5.*p.z-clock*.46)-cos(3.*p.x+clock*.49),
              cos(4.*p.x-clock*.31)+sin(4.*p.y+clock*.43));
}
vec3 pose(vec3 p, float kind, float tone, out float light){
  light=1.;
  float s=sign(tone-.5);
  if(kind<1.5){
    float duel=step(.5,kind);
    float phase=clock*.23;
    float tilt=mix(-.305+.085*sin(phase),0.,duel);
    float centre=mix(.403,.605,duel);
    p.xy=turn(mix(.305,0.,duel))*p.xy;
    float ribbon=1.-smoothstep(.014,.105,abs(p.y-p.x*.2)+abs(p.z)*.38);
    float bridge=(1.-smoothstep(.05,centre,abs(p.x)))*ribbon;
    vec3 q=p-vec3(s*centre,0.,0.);
    q.xy=turn(.16*sin(phase*2.+s)+s*clock*.092)*q.xy;
    q.xz=turn(s*clock*.145)*q.xz;
    q+=flow(q*1.8)*(.013+seed.z*.012);
    vec3 orb=q+vec3(s*centre*(1.+.032*sin(clock*.71)),0.,0.);
    float strength=controls.y;
    p=mix(orb,p+vec3(.04*sin(phase*4.+p.x*5.),.022*sin(clock*2.+p.x*8.),.05*sin(clock)),bridge);
    p.xy=turn(tilt)*p.xy;
    p.y+=duel*s*.016*sin(clock*1.1);
    p.x*=1.-strength*.026;
    light+=bridge*(.4+strength*.46)*(.5+.5*sin(clock*4.-p.x*10.));
  }else if(kind<2.5){
    p.xz=turn(.25*sin(clock*.44))*p.xz;
    p.x+=s*.1*controls.x;
    light=1.18+1.2*pow(max(0.,cos(p.y*8.+clock*2.6)),12.);
    if(controls.z>0.) light+=1.7*(1.-smoothstep(.04,.38,abs(p.y-(controls.z-3.5)*.25)));
  }else if(kind<3.5){
    p.xz=turn(clock*.16)*p.xz;
    p.xy=turn(.26)*p.xy;
    light=.83+.96*pow(max(0.,cos(p.x*6.-clock*2.)),14.);
  }else if(kind<4.5){
    float group=seed.w;
    float hover=1.-step(.1,abs(selection.x-group));
    float a=1.-step(.1,abs(selection.y-group));
    float b=1.-step(.1,abs(selection.z-group));
    float chosen=a+b;
    float mixIn=selection.w;
    p.x-=group*2./3.;
    p.xz=turn(clock*(.35-.17*abs(group)))*p.xz;
    p+=flow(p*2.)*.008;
    p*=1.+.13*hover+.11*mixIn*chosen;
    p.x+=mix(group*2./3.,.48*(b-a),mixIn);
    light=(1.-.42*step(0.,1.-abs(selection.x))*(1.-hover))*(1.-mixIn*(1.-chosen));
  }else if(kind<5.5){
    p.y=.5-(.5-p.y)*controls.w;
    p.z=0.;
    light=.74+.42*sin(p.y*12.+clock*2.);
  }else if(kind<6.5){
    p.xz=turn(.09*sin(clock*.84))*p.xz;
    p*=1.+.018*sin(clock*1.5);
    light=.45+.52*max(0.,tone-2.)+.5*pow(max(0.,cos(5.*p.y-clock*2.)),12.);
  }else{
    p.xy=turn(clock*.123)*p.xy;
    p.xz=turn(.24*sin(clock*.33))*p.xz;
    p+=flow(p)*.046;
  }
  return p;
}
void main(){
  float la,lb;
  vec3 a=pose(sourcePoint.xyz,motion.x,sourcePoint.w,la);
  vec3 b=a;
  lb=la;
  if(motion.z>0.) b=pose(destPoint.xyz,motion.y,destPoint.w,lb);
  float blend=smoothstep(0.,1.,clamp(motion.z*1.24-seed.z*.24,0.,1.));
  float burst=4.*blend*(1.-blend);
  vec3 p=mix(a,b,blend);
  p+=burst*(flow(p+seed.xyz)*(.08+.29*seed.y)+vec3(0.,0.,seed.x*.58));
  p.xy=turn(burst*(seed.x-.5)*1.1)*p.xy;
  float depth=1./max(.55,1.-p.z*.22);
  vec2 pos=cameraBox.xy+p.xy*cameraBox.zw*depth;
  vec2 delta=(pos-pointer)/max(65.,screenSize.x*.085);
  float force=1.-smoothstep(0.,1.,length(delta));
  pos+=turn(force*.9)*delta*force*72.;
  pos+=vec2(p.z*screenSize.x*.022,p.z*screenSize.y*.023)*clamp((pointer/screenSize-.5)*2.,-1.,1.)*step(0.,pointer.x);
  vec2 ndc=pos/screenSize*2.-1.;
  gl_Position=vec4(ndc.x,-ndc.y,0.,1.);
  float sparkle=pow(seed.x,9.);
  float pulse=.85+.15*sin(clock*(1.+seed.y*2.)+seed.x*87.);
  float alpha=mix(la,lb,blend)*pulse*(.33+.72*seed.y+sparkle*.35)*(.78+p.z*.52);
  colour=mix(tint(sourcePoint.w),tint(destPoint.w),blend);
  colour=mix(colour,vec3(1.,.985,.91),sparkle*.72+force*.22);
  colour*=alpha*visibility*(1.-burst*.36)*1.13;
  glow=step(.976,seed.x);
  vec2 path=b.xy-a.xy;
  tail=path/(length(path)+.001)*burst*motion.w*seed.z;
  gl_PointSize=clamp((1.57+1.58*seed.y+sparkle*2.4+glow*3.2+length(tail)*1.7)*depth*density*ratio,1.,16.);
  if(linePass>.5) colour*=.28*(1.-burst)*pow(.5+.5*sin(clock*1.7+p.y*9.+p.x*6.),2.);
}
`
const fragmentShader=`
precision highp float;
varying vec3 colour;
varying float glow;
varying vec2 tail;
uniform float linePass;
void main(){
  if(linePass>.5){gl_FragColor=vec4(colour,.72);return;}
  vec2 v=gl_PointCoord*2.-1.;
  // Stretch only along the projected path during a fast transition.
  v-=tail*dot(v,tail)/(.95+dot(tail,tail)*1.35);
  float r=dot(v,v);
  float a=exp(-r*mix(5.6,12.,glow))+glow*.175*max(0.,1.-r);
  gl_FragColor=vec4(colour,a);
}`

const types={pair:0,exchange:0,duel:1,brain:2,globe:3,models:4,chart:5,mark:6,ring:7,core:8,void:9}
export function gpu(canvas, context, get, count) {
  const renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:false,powerPreference:'low-power'})
  renderer.debug.onShaderError=()=>{throw Error('Particle shader unavailable')}
  renderer.setClearColor(0,0)
  const scene = new Scene(), camera = new OrthographicCamera(-1,1,1,-1,0,2)
  const attributes = new Map(), links=new Map()
  const random=new BufferAttribute(seeds(count),4)
  const placeholder=new BufferAttribute(new Float32Array(count*3),3)
  const uniforms = Object.fromEntries(['clock','density','ratio','visibility','screenSize','cameraBox','motion','pointer','controls','selection'].map(key=>[key,{value:0}]))
  function layer(line){
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',placeholder)
    geometry.setAttribute('seed',random)
    const material=new RawShaderMaterial({
      vertexShader,fragmentShader,uniforms:{...uniforms,linePass:{value:line?1:0}},
      transparent:true,blending:AdditiveBlending,depthTest:false,depthWrite:false
    })
    const obj=line?new LineSegments(geometry,material):new Points(geometry,material)
    obj.frustumCulled=false
    scene.add(obj)
    return obj
  }
  const field=layer(false), network=layer(true)
  let source,dest,scale=1
  function attr(kind){
    if(!attributes.has(kind)) attributes.set(kind,new BufferAttribute(get(kind),4))
    return attributes.get(kind)
  }
  return {
    resize(w,h,dpr){
      scale=dpr
      renderer.setPixelRatio(dpr)
      renderer.setSize(w,h,false)
      uniforms.screenSize.value=[w,h]
      uniforms.ratio.value=dpr
    },
    draw(state){
      const {from,to,mix,box,time,limit,velocity,mouse,controls,selection,alpha}=state
      if(from!==source || to!==dest){
        source=from
        dest=to
        for(const obj of [field, network]){
          obj.geometry.setAttribute('sourcePoint',attr(from))
          obj.geometry.setAttribute('destPoint',attr(to))
        }
        if(!links.has(from)) links.set(from,new BufferAttribute(linksFor(get(from)),1))
        network.geometry.setIndex(links.get(from))
      }
      network.visible=from!=='chart' && from!=='void' && limit>7000 && mix<.45
      field.geometry.setDrawRange(0,limit)
      uniforms.cameraBox.value=box
      uniforms.clock.value=time
      uniforms.density.value=Math.min(1.6,Math.max(.72,box[2]/540+.16)/state.quality)*(scale<1.2?1.08:1)
      uniforms.motion.value=[types[from],types[to],mix,velocity]
      uniforms.pointer.value=mouse
      uniforms.controls.value=controls
      uniforms.selection.value=selection
      uniforms.visibility.value=alpha
      renderer.render(scene,camera)
    },
    dispose(){
      for(const obj of [field,network]){obj.geometry.dispose(); obj.material.dispose()}
      renderer.dispose()
    }
  }
}
