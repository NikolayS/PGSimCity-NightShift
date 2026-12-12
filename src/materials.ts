import { mark, type Logo } from './marks'
import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

let seed = 717
export function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
export function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')!
}
export function texture(c: CanvasRenderingContext2D) {
  const t = new T.CanvasTexture(c.canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function sign(text: string, ratio: number, color: string, background = '#041020', small = '') {
  const c = surface(1024, Math.round(1024 / ratio)),
    h = c.canvas.height
  c.fillStyle = background
  c.fillRect(0, 0, 1024, h)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '800 ' + h * (small ? 0.69 : 0.87) + 'px "Barlow Condensed", sans-serif'
  c.fillStyle = color
  c.shadowColor = color
  c.shadowBlur = 7
  c.fillText(text, 512, h * (small ? 0.364 : 0.46), 944)
  if (small) {
    c.font = '500 ' + h * 0.13 + 'px "IBM Plex Mono", monospace'
    c.fillText(small, 512, h * 0.82, 940)
  }
  c.fillStyle = '#0002'
  for (let i = 1; i < h; i += 4) c.fillRect(0, i, 1024, 1)
  return texture(c)
}

export function marquee(name: Logo) {
  const c = surface(1100, 800)
  const glow = name === 'prometheus' ? '#df5324' : '#358fdd'
  const back = c.createRadialGradient(550, 385, 34, 550, 385, 670)
  back.addColorStop(0, glow + '4a')
  back.addColorStop(1, '#020e1a')
  c.fillStyle = '#020b16'
  c.fillRect(0, 0, 1100, 800)
  c.fillStyle = back
  c.fillRect(0, 0, 1100, 800)
  c.shadowBlur = 25
  c.shadowColor = glow
  mark(c, name, 74, 44, 952, 551)
  c.fillStyle = '#def4ff'
  c.textAlign = 'center'
  c.font = '700 69px Barlow'
  c.fillText(
    { postgres: 'PostgreSQL', prometheus: 'Prometheus', postgis: 'Spatial queries' }[name],
    550,
    709,
  )
  return texture(c)
}

// The window atlas has room interiors, blinds, lit ceilings and a separate shadow for each mullion.
export function offices(style: number) {
  const c = surface(1536, 3072)
  const cols = style === 1 ? 8 : 12,
    rows = 16,
    w = 1536 / cols,
    h = 3072 / rows
  c.fillStyle = style === 2 ? '#131821' : '#0a1521'
  c.fillRect(0, 0, 1536, 3072)
  const palette = ['#99c4e2', '#accfff', '#47c6ed', '#e8b48b', '#ffd191', '#9ff2fa']
  for (let row = 0; row < rows; row++) {
    const floorLight = random(),
      hue = palette[Math.floor(random() * 6)]
    for (let col = 0; col < cols; col++) {
      c.save()
      c.translate(col * w, row * h)
      const margin = style === 2 ? 16 : 5,
        sill = style === 1 ? 48 : style === 2 ? 62 : 21
      const bright = random() < 0.13 + 0.53 * floorLight * floorLight
      const lit = bright ? random() * 0.68 + 0.25 : 0
      const tint = bright ? (random() > 0.16 ? hue : '#ffd9aa') : '#204367'
      const gradient = c.createLinearGradient(0, 0, 0, h)
      gradient.addColorStop(0, '#21374a')
      gradient.addColorStop(0.4, '#0a1522')
      gradient.addColorStop(1, '#142638')
      c.fillStyle = gradient
      c.fillRect(margin, 4, w - 2 * margin, h - sill)
      c.fillStyle = tint
      c.globalAlpha = bright ? lit * 0.84 : random() * 0.24
      c.fillRect(margin, 4, w - 2 * margin, h - sill)
      c.globalAlpha = 1
      if (bright) {
        c.fillStyle = '#08121b55'
        c.fillRect(margin, 40, w - 2 * margin, h - sill - 36)
        c.fillStyle = tint
        c.globalAlpha = lit
        c.fillRect(margin + 2, 14, w - 2 * margin - 4, 7)
        c.fillRect(margin + 5, 32, w - 2 * margin - 10, 3)
        c.fillStyle = '#0b2331'
        for (let i = 0; i < 8; i++) {
          c.globalAlpha = random() * 0.7
          const size = random() * 42
          c.fillRect(margin + random() * (w - 2 * margin - 19), h - sill - size, 18, size)
        }
      }
      c.globalAlpha = 1
      if (random() < 0.51) {
        const length = 10 + random() * (h - sill - 12)
        c.fillStyle = '#0a152c97'
        c.fillRect(margin, 4, w - 2 * margin, length)
        c.fillStyle = '#94abc52d'
        for (let k = 4; k < length; k += 5) c.fillRect(margin, k, w - margin * 2, 1)
      }
      c.fillStyle = '#040b14'
      c.fillRect(w / 2, 0, 4, h - sill + 5)
      c.fillRect(0, h - sill + 4, w, 6)
      c.fillStyle = '#41637a'
      c.fillRect(0, h - sill + 10, w, 2)
      c.fillStyle = '#293e50'
      c.fillRect(0, 0, 2, h)
      c.restore()
    }
  }
  return texture(c)
}

const pavement = {
  uniforms: {
    color: { value: null },
    textureMatrix: { value: null },
    tDiffuse: { value: null },
    road: { value: null },
    rough: { value: null },
    paving: { value: null },
    lightMap2D: { value: null },
    occlusion: { value: null },
    time: { value: 0 },
    fallback: { value: false },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 reflection;
    varying vec3 pos;
    void main(){
      pos=(modelMatrix*vec4(position,1.)).xyz;
      reflection=textureMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse,road,rough,paving,lightMap2D,occlusion;
    uniform float time;
    uniform bool fallback;
    varying vec4 reflection;
    varying vec3 pos;
    float line(float x, float w){
      float aa=min(fwidth(x)*0.6,.08);
      return 1.-smoothstep(w-aa,w+aa+.0001,abs(x));
    }
    float hash(vec2 p){return fract(sin(dot(p,vec2(81.52,42.11)))*4573.1);}
    void main(){
      vec2 p=pos.xz;
      vec3 view=cameraPosition-pos;
      float d=length(view);
      // Asphalt follows the aprons of the server districts. Inside the pit there are no fragments.
      vec2 g=vec2(min(abs(abs(p.x)-124.),abs(p.x)),min(min(abs(p.y+158.),abs(p.y+108.)),abs(p.y-124.)));
      float a=min(g.x,g.y),b=max(g.x,g.y);
      bool sidewalk=a>5.8;
      vec2 uv=p*.27;
      vec3 stone=texture2D(road,uv).rgb;
      float patches=texture2D(paving,p*.061).r;
      vec2 n=texture2D(rough,uv).rg-.5;
      vec2 low=texture2D(rough,uv*.24).rg-.5;
      vec2 tile=abs(fract(p*vec2(.78,.53)+.18)-.5);
      float grout=line(max(tile.x,tile.y)-.5,.007);
      // Broken puddles in the aggregate. Painted markings and grout hold less water.
      float wet=smoothstep(.14,.34,patches+stone.r*.15+.025*low.x);
      if(sidewalk)wet*=1.-.58*grout;
      vec2 rippleGrid=p*1.32;
      float rnd=hash(floor(rippleGrid));
      vec2 delta=fract(rippleGrid)-.3-rnd*.4;
      float ring=fract(time*1.48+rnd*7.);
      n+=delta*line(length(delta)-ring*.31,.012)*(1.-ring)*.26*wet;
      float grain=clamp(1.-wet*.88+grout*.2,.04,1.);
      vec2 warp=(n*.27+low*.08)*grain*vec2(.24,1.0);
      vec3 reflected=vec3(.031,.07,.145);
      if(!fallback){
      vec2 r=reflection.xy/reflection.w + warp;
      reflected=texture2D(tDiffuse,r).rgb*.4;
      reflected+=texture2D(tDiffuse,r+warp*1.1+vec2(0,.005)).rgb*.2;
      reflected+=texture2D(tDiffuse,r-warp*.68-vec2(0,.005)).rgb*.2;
      reflected+=texture2D(tDiffuse,r+warp*1.9).rgb*.2;
      }
      vec3 light=texture2D(lightMap2D,p/1200.+.5).rgb;
      vec3 base=stone*.27;
      if(sidewalk){
        base=texture2D(paving,uv).rgb*.52*(1.-grout*.77);
        base*=1.-.65*line(a-5.99,.015);
        base*=1.-.38*smoothstep(8.,10.,a);
        float stripe=line(abs(mod(p.x+12.,24.)-12.)-5.1,.055);
        base+=vec3(.33,.23,.08)*stripe*step(.3,pos.y)*step(.45,fract(p.y/4.));
      } else {
        float median=line(a-.135,.046)*step(8.,b);
        float edge=line(a-5.28,.06)*step(7.5,b);
        float crosswalk=step(6.25,b)*step(b,8.55)*line(fract((a+.18)*1.3)-.5,.265)*step(a,5.18);
        float stopline=step(a,5.22)*line(b-9.,.115);
        float wear=smoothstep(.085,.28,stone.r+.04);
        base=mix(base,vec3(.95,.49,.083),median*wear);
        base=mix(base,vec3(.59,.67,.69),max(max(edge,crosswalk),stopline)*wear);
        base*=1.-.6*line(a-5.76,.065);
      }
      float fresnel=pow(1.-abs(view.y)/d,3.);
      float amount=(.08+.47*fresnel)*(.34+.72*wet)*(sidewalk?.79:1.);
      vec2 floorUV=p/640.+.5;
      float shade=1.;
      if(max(abs(p.x),abs(p.y))<319.){
        float tight=textureLod(occlusion,floorUV,1.).r;
        float broad=textureLod(occlusion,floorUV,3.8).r;
        shade=mix(.31,1.,tight)*mix(.46,1.,broad);
      }
      vec3 result=base*(vec3(.12,.23,.34)+light*1.85)*shade+reflected*amount*mix(.66,1.,shade);
      result+=light*shade*(.021+.045*wet)*max(0.,1.+n.x);
      // Passing carriage windows leave moving streaks on the wet road under the viaduct.
      vec2 train=p-vec2(sin(time*.187)*88.,-159.);
      float track=abs(abs(train.y)-3.);
      float gleam=1.-smoothstep(.28,.48,abs(fract(train.x)-.5));
      result+=vec3(.17,.089,.026)*shade*(.34+.66*gleam)*wet*
        exp(-track*track*.51)*(1.-smoothstep(27.,32.,abs(train.x)));
      float fog=1.-exp(-.000009*d*d);
      gl_FragColor=vec4(mix(result,vec3(.018,.056,.117),fog),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}
export function makeStreet(
  geometry: T.BufferGeometry,
  road: T.Texture,
  rough: T.Texture,
  paving: T.Texture,
  light: T.Texture,
) {
  const plane = new Reflector(geometry, {
    textureWidth: 768,
    textureHeight: 432,
    multisample: 0,
    shader: pavement,
  })
  plane.rotation.x = -Math.PI / 2
  const u = (plane.material as T.ShaderMaterial).uniforms
  u.road.value = road
  u.rough.value = rough
  u.paving.value = paving
  u.lightMap2D.value = light
  return { plane, clock: u.time, occlusion: u.occlusion }
}
