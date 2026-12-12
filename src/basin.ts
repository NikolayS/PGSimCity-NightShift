import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { BUFFER_POOL_GATES, CITY } from '../upstream/src/world/layout'
import { reflectionLayer } from './streetLight'
import { poolVertex, poolFragment, copingFragment, diveVertex, diveFragment } from './waterShader'

import { waveField, waterBudget, Wake } from './ripples'

const edge = CITY.buf.halfSpan
export function basin(scene: T.Scene, surface: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>, sky: T.Texture) {
  const water = surface.material
  // Leave the simulation in charge of the plane's position, visibility and
  // clock. Subdivide its identical footprint to displace the waterline.
  const size = surface.geometry.parameters.width
  const plane = new T.PlaneGeometry(size, size, 160, 160)
  surface.geometry = plane
  const mirror = new Reflector(plane, {
    textureWidth: 1,
    textureHeight: 1,
    multisample: 0,
    clipBias: 0.001,
  })
  const target = mirror.getRenderTarget()
  target.texture.name = 'Night Shift pool reflection'
  const m = (mirror.material as T.ShaderMaterial).uniforms
  const wave = waveField()
  const u = water.uniforms
  const wake = new Wake()
  const impacts = Array.from({ length: 4 }, () => new T.Vector4(0, 0, -20, 0))
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const shafts = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: T.AdditiveBlending,
      uniforms: {
        waves: { value: wave },
        elapsed: { value: 0 },
        level: { value: 0 },
        bed: { value: CITY.buf.baseY },
      },
      vertexShader: diveVertex,
      fragmentShader: diveFragment,
    }),
  )
  shafts.frustumCulled = false
  shafts.visible = false
  shafts.renderOrder = 450
  shafts.name = 'pool.dappled.light'
  scene.add(shafts)
  let cursor = 0
  const canvas = new T.Vector2()
  const at = (side: string) => BUFFER_POOL_GATES.find((g) => g.side === side)!.at
  const gateStarts = new T.Vector4(at('north'), at('south'), at('west'), at('east'))
  Object.assign(u, {
    textureMatrix: m.textureMatrix,
    tDiffuse: m.tDiffuse,
    nightSky: { value: sky },
    waves: { value: wave },
    uHalf: { value: edge },
    uLevel: { value: 0 },
    uBed: { value: CITY.buf.baseY },
    uRamp: { value: new T.Vector2(CITY.deck.top, CITY.buf.accessRun) },
    uRain: { value: 1 },
    uDetail: { value: 1 },
    uHits: { value: impacts },
    uMotion: { value: wake.motion },
    uSweep: { value: new T.Vector3(0, 0, 1e4) },
    uFrame: { value: null },
    uCanvas: { value: canvas },
    uGates: { value: gateStarts },
  })
  const boundary = scene.getObjectByName('shared.buffers.coping.wall') as T.InstancedMesh
  const lining = new T.ShaderMaterial({
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      uLevel: u.uLevel,
      uTime: u.uTime,
      waves: u.waves,
    },
    fog: true,
    vertexShader: `
    varying vec3 pos;
    #include <common>
    #include <fog_pars_vertex>
    #include <logdepthbuf_pars_vertex>
    void main(){
      vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
      pos=world.xyz;
      vec4 mvPosition=viewMatrix*world;
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: copingFragment,
  })
  lining.userData.pgTheme = true
  boundary.material = lining
  water.vertexShader = poolVertex
  water.fragmentShader = poolFragment
  water.forceSinglePass = true
  water.needsUpdate = true
  const view = new T.Quaternion(),
    eye = new T.Vector3()
  let last = -Infinity,
    height = -50,
    quality = '',
    capture: T.FramebufferTexture | undefined
  let preset = 'reduced',
    time = 0
  const mirrorTime = () => (preset === 'ultra' ? 1 / 45 : 1 / 15)
  surface.onBeforeRender = (renderer, world, camera, geometry, material, group) => {
    const y = surface.position.y,
      p = camera.position
    wake.sample(p, y, time, reduced.matches)
    const dist = Math.max(Math.abs(p.x), Math.abs(p.z)) - edge
    const proximity =
      (1 - T.MathUtils.smoothstep(dist, 6, 38)) * (1 - T.MathUtils.smoothstep(Math.abs(p.y - y), 16, 56))
    const detailed = proximity > 0 && preset !== 'low'
    u.uLevel.value = y
    u.uDetail.value = detailed ? proximity : 0
    u.uRain.value = !reduced.matches && detailed ? proximity : 0
    u.uReflectionStrength.value = 0
    u.uFrame.value = null
    if (!detailed) return
    renderer.getDrawingBufferSize(canvas)
    if (p.y > y + 0.035) {
      const elapsed = time - last
      if (
        elapsed >= mirrorTime() ||
        elapsed < 0 ||
        quality !== preset ||
        Math.abs(height - y) > 0.04 ||
        Math.abs(view.dot(camera.quaternion)) < 0.998 ||
        eye.distanceToSquared(p) > 0.26
      ) {
        const [w, h] = waterBudget(canvas.x, canvas.y, preset)
        target.setSize(w, h)
        u.uTexelSize.value.set(1 / w, 1 / h)
        mirror.matrixWorld.copy(surface.matrixWorld)
        mirror.getReflectionCamera(camera).layers.set(reflectionLayer)
        const auto = scene.matrixWorldAutoUpdate
        scene.matrixWorldAutoUpdate = false
        try {
          mirror.onBeforeRender(renderer, world, camera, geometry, material, group)
        } finally {
          scene.matrixWorldAutoUpdate = auto
        }
        last = time
        quality = preset
        view.copy(camera.quaternion)
        eye.copy(p)
        height = y
      }
      u.uReflectionStrength.value = proximity * T.MathUtils.smoothstep(p.y - y, 0.035, 0.16)
    }
    // Capture the already drawn pool bed and page columns for refraction.
    // Only the HDR path has a matching linear floating point framebuffer.
    const frame = renderer.getRenderTarget()
    if (
      frame &&
      frame.texture.type === T.HalfFloatType &&
      frame.width === canvas.x &&
      frame.height === canvas.y &&
      frame.samples === 0
    ) {
      if (!capture || capture.image.width !== canvas.x || capture.image.height !== canvas.y) {
        capture?.dispose()
        capture = new T.FramebufferTexture(canvas.x, canvas.y)
        capture.type = T.HalfFloatType
        capture.minFilter = capture.magFilter = T.LinearFilter
        capture.name = 'Buffer Pool transmission'
      }
      renderer.copyFramebufferToTexture(capture)
      u.uFrame.value = capture
    }
    u.uDetail.value = u.uFrame.value ? proximity : 0
  }
  water.addEventListener('dispose', () => {
    mirror.dispose()
    plane.dispose()
    capture?.dispose()
    shafts.removeFromParent()
    shafts.geometry.dispose()
    shafts.material.dispose()
    wave.dispose()
    lining.dispose()
  })
  return {
    tick(t: number, level: string, underwater: boolean) {
      shafts.visible = underwater && level !== 'low'
      if (shafts.visible) {
        shafts.material.uniforms.elapsed.value = reduced.matches ? 0 : t
        shafts.material.uniforms.level.value = surface.position.y
      }
      time = t
      preset = level
      u.uLevel.value = surface.position.y
    },
    splash(x: number, z: number, strength: number) {
      if (!reduced.matches && strength > 0) {
        impacts[cursor].set(x, z, u.uTime.value, Math.min(1, strength))
        cursor = (cursor + 1) % impacts.length
      }
    },
  }
}
