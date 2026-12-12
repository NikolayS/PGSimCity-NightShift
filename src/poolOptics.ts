import * as T from 'three'
import { basin } from './basin'
import { CITY } from '../upstream/src/world/layout'

// Keep the overview's frame heights, colours and sweep position. At eye level
// the non-solid data needs to let the swimmer see the next frame and the exit.
export function poolOptics(scene: T.Scene, sky: T.Texture) {
  // An overview light meant for the storage pit sits in the south ramp's
  // sightline. Keep its light in the excavation, below the basin floor.
  for (const lamp of scene.getObjectByName('storage')!.children) {
    if (lamp instanceof T.PointLight && lamp.position.y > CITY.deck.top)
      lamp.position.y = CITY.buf.baseY - 12
  }
  const group = scene.getObjectByName('shared.buffers')!
  const surface = scene.getObjectByName('buffer.water.surface') as T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  const water = surface.material
  const optics = basin(scene, surface, sky)
  // Replace the overview's screen-space strokes with a displaced surface.
  // The frame grid remains visible through the water and in the dive view.
  const grid = scene.getObjectByName('buffer.water.surface-grid')
  if (grid) grid.layers.disable(0)
  for (const obj of surface.parent!.children) if (obj.name === 'buffer.water.ripple') obj.layers.disable(0)
  for (const mesh of group.children) {
    if (!(mesh instanceof T.Mesh)) continue
    // Float the original readout above the new North Causeway sign.
    if (mesh.position.y > 10 && mesh.material.map) {
      mesh.position.y += 6.5
      mesh.renderOrder = 1
    }
    if (
      mesh.material.blending === T.AdditiveBlending &&
      mesh.geometry instanceof T.BoxGeometry &&
      mesh.geometry.parameters.width > 80
    ) {
      // Keep the clock hand and its trail without a wall across the skyline.
      mesh.material.opacity = 0.013
    }
    if (mesh.material.name.startsWith('neon:')) {
      const blade = (mesh.material as T.MeshBasicMaterial).clone()
      water.uniforms.uSweep.value = mesh.position
      blade.color.setHex(0xffbc52).multiplyScalar(2.2)
      blade.transparent = true
      blade.depthWrite = false
      blade.opacity = 0.46
      blade.onBeforeCompile = (s) => {
        s.vertexShader =
          'varying float beamHeight;\n' +
          s.vertexShader.replace(
            '#include <begin_vertex>',
            `
        #include <begin_vertex>
        beamHeight=uv.y;`,
          )
        s.fragmentShader =
          'varying float beamHeight;\n' +
          s.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
        diffuseColor.a*=smoothstep(0.,.18,beamHeight)*(1.-smoothstep(.43,.96,beamHeight));
        #include <opaque_fragment>`,
          )
      }
      blade.userData.pgTheme = true
      mesh.material = blade
      mesh.scale.set(0.106, 1, 0.042)
    }
    if (!(mesh instanceof T.InstancedMesh) || mesh.material.name !== 'shmem.liveData') continue
    const glass = (mesh.material as T.MeshBasicMaterial).clone()
    glass.transparent = true
    glass.depthWrite = false
    glass.userData.pgTheme = true
    glass.onBeforeCompile = (shader) => {
      shader.uniforms.tide = water.uniforms.uTime
      shader.uniforms.poolExtent = { value: CITY.buf.halfSpan }
      shader.vertexShader =
        'varying vec3 frameWorld;varying vec2 faceUv;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        faceUv=uv;
        frameWorld=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;`,
        )
      shader.fragmentShader =
        'uniform float tide,poolExtent; varying vec3 frameWorld; varying vec2 faceUv;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec2 edgeDist=min(faceUv,1.-faceUv);
        float rim=1.-smoothstep(.002,.018,min(edgeDist.x,edgeDist.y));
        float nearPool=(1.-smoothstep(poolExtent+2.,poolExtent+10.,max(abs(cameraPosition.x),abs(cameraPosition.z))))*step(-3.,cameraPosition.y);
        float range=length(frameWorld-cameraPosition);
        float nearEye=nearPool*(1.-smoothstep(6.,20.,range));
        vec2 p=frameWorld.xz+frameWorld.y*.31;
        float glimmer=sin(p.x*3.+sin(p.y*2.-tide*.71)+tide*.55)+sin(p.y*3.4-p.x*.8+tide*.58);
        float caustic=pow(max(0.,1.-abs(glimmer)*1.7),4.);
        float glass=nearPool*(1.-smoothstep(6.,12.,cameraPosition.y));
        outgoingLight*=mix(1.,.26+rim*.68+caustic*.12,glass);
        outgoingLight+=glass*vec3(.012,.115,.17)*(.12+.88*rim+.32*caustic);
        diffuseColor.a*=mix(1.,(.48-.28*nearEye+rim*.39)*smoothstep(.6,2.5,range),glass);
        #include <opaque_fragment>`,
        )
    }
    mesh.material = glass
  }
  return optics
}
