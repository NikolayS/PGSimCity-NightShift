// Offline lighting and optics for the trailer’s aerial views. Keep the island, buildings,
// shore and moving query paths in world space. No map image is composited over the frame.
import * as T from 'three'
import type { buildCity } from './city'
import { approachPath } from './arrival'
import { PLAN_UP } from '../upstream/src/world/slonik'
import { makeRng } from '../upstream/src/core/util'
type City = Awaited<ReturnType<typeof buildCity>>

export function aerialRig(city: City) {
  const {
    camera,
    flights,
    gfx: { scene, renderer },
  } = city
  const sea = scene.getObjectByName('world.sea') as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  const sky = scene.getObjectByName('Night sky')!
  const towers = scene.getObjectByName('Office lights') as T.InstancedMesh<T.BoxGeometry, T.ShaderMaterial>
  const streets = scene.getObjectByName('Wet streets') as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  const near = camera.near,
    exposure = renderer.toneMappingExposure
  // The far view needs a longer atmospheric falloff and a softer source than the pavement camera.
  const restore = new Map<T.ShaderMaterial, string>()
  function relight(m: T.ShaderMaterial, needle: string, code: string) {
    if (!m.fragmentShader.includes(needle)) throw Error('Missing aerial lighting pass ' + needle)
    if (!restore.has(m)) restore.set(m, m.fragmentShader)
    m.fragmentShader = m.fragmentShader.replace(needle, code)
    m.needsUpdate = true
  }
  relight(
    towers.material,
    'v=v*spec.b',
    `
      vec3 tint=mix(vec3(.45,.86,1.0),vec3(1.74,.78,.24),smoothstep(.46,.9,spec.g));
      v=v*mix(vec3(1.),tint*2.9,smoothstep(18.,150.,cameraPosition.y))*spec.b`,
  )
  relight(towers.material, '.000004*d*d', 'mix(.000004,.0000013,smoothstep(18.,150.,cameraPosition.y))*d*d')
  relight(
    streets.material,
    '.000009*d*d',
    'mix(.000009,.0000017,smoothstep(18.,150.,cameraPosition.y))*d*d',
  )
  relight(
    streets.material,
    'vec3 light=texture2D(lightMap2D,p/1200.+.5).rgb;',
    `
     vec4 spill=texture2D(lightMap2D,p/1200.+.5);
     vec3 light=spill.rgb*spill.a;
     // Resolve pools of street light below the footprint of a single pixel.
     vec2 grid=abs(mod(p-vec2(-460.,-565.)+18.,36.)-18.);
     float edge=min(grid.x,grid.y);
     float lamp=exp(-abs(edge-16.)*.68)*smoothstep(.12,.74,spill.a);
     light+=vec3(1.2,.47,.095)*lamp*(.23+.8*smoothstep(.27,.7,hash(floor(p/3.))));
     light=mix(spill.rgb,light,smoothstep(18.,150.,cameraPosition.y));
  `,
  )
  relight(
    sea.material,
    'gl_FragColor = vec4( col, 1.0 );',
    `
     vec3 lit=vec3(.003,.016,.042);
     float moonlight=.6+.4*wetFbm(p*.005+.23*normal.xz);
     col+=lit*moonlight+vec3(.002,.083,.165)*exp(-shore*.024)*(.66+.55*height);
     gl_FragColor=vec4(col,1.);
  `,
  )
  const rim = new Map<T.MeshBasicMaterial | T.LineBasicMaterial, T.Color>()
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh || o instanceof T.Line)) return
    if (o.name === 'ground.edgeLight' || o.name === 'ground.edgeHalo') {
      const mat = o.material as T.MeshBasicMaterial
      rim.set(mat, mat.color.clone())
      mat.color.setRGB(0.08, 1.4, 3)
    }
    if (o.material.name === 'Night architecture' && !restore.has(o.material))
      relight(o.material, '.000005*d*d', 'mix(.000005,.0000012,smoothstep(18.,150.,cameraPosition.y))*d*d')
  })
  sky.scale.setScalar(2.4)
  camera.near = 12 // Keep the road overlays distinguishable at a kilometre.
  camera.updateProjectionMatrix()

  // Apparent light diameter is larger than a sub-pixel drone lamp or a mast beacon.
  const beacons = new T.BufferGeometry()
  const capacity = towers.count * 18 + flights.locations.length
  const xyz = new T.BufferAttribute(new Float32Array(capacity * 3), 3)
  const rgb = new T.BufferAttribute(new Float32Array(xyz.array.length), 3)
  const matrix = new T.Matrix4()
  const tint = new T.Color()
  let lights = 0
  const rand = makeRng(124)
  function lamp(x: number, y: number, z: number, r: number, g: number, b: number) {
    xyz.setXYZ(lights, x, y, z)
    rgb.setXYZ(lights++, r, g, b)
  }
  for (let i = 0; i < towers.count; i++) {
    towers.getMatrixAt(i, matrix)
    const m = matrix.elements
    const x = m[12],
      z = m[14],
      roof = m[13] + m[5] / 2
    lamp(x, roof + 6.6, z, 1, 0.075, 0.015)
    // Fixed strips along the actual roof edges and entrance lights at street height.
    const amber = rand() < 0.56
    for (const side of [-1, 1]) {
      const lit = rand() > 0.35
      for (let j = 0; j < 5; j++) {
        if (rand() < 0.13) continue
        if (lit)
          lamp(
            x + (j - 2) * m[0] * 0.18,
            roof + 0.52,
            z + side * m[10] * 0.48,
            ...((amber ? [0.4, 0.175, 0.039] : [0.037, 0.23, 0.43]) as [number, number, number]),
          )
      }
      if (m[13] - m[5] / 2 < 1)
        for (let j = -1; j <= 1; j++)
          lamp(x + side * (m[0] * 0.5 + 1.1), 2.5, z + j * m[10] * 0.4, 0.81, 0.31, 0.063)
    }
  }
  beacons.setAttribute('position', xyz)
  beacons.setAttribute('lit', rgb)
  const mat = new T.ShaderMaterial({
    uniforms: { clock: { value: 0 }, ratio: { value: 1 } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `attribute vec3 lit; varying vec3 light; uniform float ratio,clock;
     void main(){
       vec4 p=modelViewMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*p;
       bool roof=lit.r==1.;
       float phase=dot(position.xz,vec2(.142,.343));
       float signal=roof? .13+.62*pow(.5+.5*cos(phase+clock*4.),6.):1.;
       light=lit*signal*smoothstep(15.,115.,cameraPosition.y);
       gl_PointSize=ratio*(roof?15.:max(lit.r,max(lit.b,lit.g))<.95?12.:31.)*clamp(490./-p.z,.67,1.64);
     }`,
    fragmentShader: `varying vec3 light;
     void main(){
       vec2 uv=gl_PointCoord-.5;
       float r=length(uv);
       gl_FragColor=vec4(light,2.*exp(-r*r*410.)+.42*exp(-r*7.)*(1.-smoothstep(.33,.5,r)));
     }`,
  })
  const points = new T.Points(beacons, mat)
  points.frustumCulled = false
  points.renderOrder = 14
  points.onBeforeRender = () => {
    for (let i = 0; i < flights.count; i++) {
      const j = lights + i,
        f = flights.locations[i]
      xyz.setXYZ(j, f.pos.x, f.pos.y + 0.86, f.pos.z)
      tint.setHex(f.color).multiplyScalar(1.6)
      rgb.setXYZ(j, tint.r, tint.g, tint.b)
    }
    beacons.setDrawRange(0, lights + flights.count)
    xyz.needsUpdate = rgb.needsUpdate = true
  }
  scene.add(points)
  const dims = renderer.getDrawingBufferSize(new T.Vector2())
  mat.uniforms.ratio.value = dims.y / 1080
  const arrival = approachPath(PLAN_UP)
  const project = new T.Vector3()
  return {
    project(x: number, y: number, z: number) {
      project.set(x, y, z).project(camera)
      return [(1 + project.x) * 50, (1 - project.y) * 50]
    },
    approach(frame: number, elapsed: number) {
      const [x, y, z, yaw, pitch, fov, roll, offset] = arrival(frame)
      const high = T.MathUtils.smoothstep(y, 18, 180)
      camera.near = near + (12 - near) * T.MathUtils.smoothstep(y, 18, 340)
      camera.setViewOffset(1920, 1080, offset, 0, 1920, 1080)
      mat.uniforms.clock.value = elapsed
      renderer.toneMappingExposure =
        exposure + (1.33 - exposure) * high + 0.09 * T.MathUtils.smoothstep(y, 285, 1050)
      sky.scale.setScalar(1 + 1.4 * high)
      for (const [m, c] of rim) m.color.copy(c).lerp(tint.setRGB(0.08, 1.4, 3), high)
      return [x, y, z, yaw, pitch, fov, roll]
    },
    flyby(t: number) {
      mat.uniforms.clock.value = t
      renderer.toneMappingExposure = 1.14
    },
    release() {
      scene.remove(points)
      beacons.dispose()
      mat.dispose()
      for (const [m, src] of restore) {
        m.fragmentShader = src
        m.needsUpdate = true
      }
      for (const [m, c] of rim) m.color.copy(c)
      camera.clearViewOffset()
      camera.near = near
      camera.updateProjectionMatrix()
      sky.scale.setScalar(1)
      renderer.toneMappingExposure = exposure
    },
  }
}
