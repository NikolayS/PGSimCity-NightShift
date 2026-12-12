import * as T from 'three'
import { surface } from './materials'

// Keep reflections separate from PGSimCity's orbit-only floor text on layer 2.
export const reflectionLayer = 7

// One static mask for the lower floors of the actual city, including infill.
// The mip chain gives the pavement shader both close and diffuse occlusion.
export function contactMap(blockers: T.Box3[]) {
  const c = surface(2048, 2048)
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 2048, 2048)
  c.translate(1024, 1024)
  c.scale(3.2, -3.2)
  c.fillStyle = '#000'
  for (const { min, max } of blockers) {
    if (min.y > 1.05 || max.y < 1.7 || min.x > 320 || min.z > 320 || max.x < -320 || max.z < -320) continue
    c.fillRect(min.x - 0.06, min.z - 0.06, max.x - min.x + 0.12, max.z - min.z + 0.12)
  }
  return new T.CanvasTexture(c.canvas)
}

export type Lamp = [number, number, number, number, number]

// All the lamps share one draw, with depth-tested halos and a second set of
// vertical light shafts. A shaft faces the eye in azimuth but stays upright.
export function lampMist(scene: T.Scene, lamps: Lamp[], clock: { value: number }) {
  const inst = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
    varying vec2 coord;
    varying vec3 tint;
    varying float down;
    void main(){
      vec3 base=instanceMatrix[3].xyz;
      float size=instanceMatrix[0][0];
      down=instanceMatrix[1][1];
      float d=distance(cameraPosition,base);
      vec4 p=viewMatrix*vec4(base,1.);
      if(down<.5){
        p.xy+=position.xy*size;
      }else{
        vec2 axis=normalize(cameraPosition.xz-base.xz+vec2(.00001));
        vec3 right=vec3(axis.y,0.,-axis.x);
        vec3 q=base+right*position.x*6.6;
        q.y-=base.y*(1.-uv.y);
        p=viewMatrix*vec4(q,1.);
      }
      coord=uv;
      tint=instanceColor*smoothstep(.1,1.6,d)*(1.-smoothstep(38.,90.,d));
      gl_Position=projectionMatrix*p;
    }`,
      fragmentShader: `
    uniform float clock;
    varying vec2 coord;
    varying vec3 tint;
    varying float down;
    void main(){
      vec2 q=coord*2.-1.;
      float a;
      if(down<.5){
        float r=dot(q,q);
        float core=.45/(1.+82.*r);
        float flare=.07*exp(-abs(q.y)*88.)*(1.-abs(q.x));
        a=(core+flare)*(1.-smoothstep(.09,1.,r));
      }else{
        float fall=1.-coord.y;
        float x=q.x/(.068+.93*fall);
        float scatter=exp(-x*x*4.)*smoothstep(0.,.05,fall);
        float drift=.94+.06*sin(q.x*19.+sin(q.y*4.+clock*.58)+clock*.95);
        a=scatter*drift*(.058+.26*exp(-fall*7.))*smoothstep(0.,.28,coord.y);
      }
      gl_FragColor=vec4(tint,a);
    }`,
    }),
    lamps.length * 2,
  )
  let n = 0
  const matrix = new T.Matrix4()
  for (const [x, y, z, color, size] of lamps) {
    const tint = new T.Color(color)
    inst.setMatrixAt(n, matrix.makeScale(size, 0, 1).setPosition(x, y, z))
    inst.setColorAt(n++, tint)
    if (size > 5) {
      inst.setMatrixAt(n, matrix.makeScale(size, 1, 1).setPosition(x, y, z))
      inst.setColorAt(n++, tint)
    }
  }
  inst.count = n
  inst.frustumCulled = false
  scene.add(inst)
  return inst
}
