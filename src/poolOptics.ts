import * as T from 'three'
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
  // Use the same moving normals as PGSimCity. Reflect the existing skydome
  // at night without paying for a second render of the city.
  water.uniforms.nightSky = { value: sky }
  water.fragmentShader =
    'uniform sampler2D nightSky;\n' +
    water.fragmentShader.replace(
      'gl_FragColor = vec4( col, alpha );',
      `
    vec3 r=reflect(-viewDirection,waveNormal);
    vec2 uvSky=vec2(.5-atan(r.z,r.x)*.159155,.5+asin(clamp(r.y,-1.,1.))*.31831);
    vec3 skyLight=texture2D(nightSky,uvSky).rgb;
    float crest=smoothstep(.015,.075,dot(slope,vec2(.73,.69)));
    float sheen=(.12+.53*fresnel)*mid;
    col=mix(col,skyLight*vec3(.29,.74,1.05)+vec3(.015,.1,.15),sheen);
    col+=vec3(.12,.41,.52)*crest*fine*(.4+fresnel);
    alpha+=sheen*(1.-alpha)*.66;
    gl_FragColor=vec4(col,alpha);`,
    )
  for (const obj of surface.parent!.children)
    if (obj.name === 'buffer.water.ripple' && obj instanceof T.Mesh) obj.material.color.setHex(0x507c94)
  for (const mesh of group.children) {
    if (!(mesh instanceof T.Mesh)) continue
    // Float the original readout above the new North Causeway sign.
    if (mesh.position.y > 10 && mesh.material.map) mesh.position.y += 6.5
    if (mesh.material.name.startsWith('neon:')) {
      const blade = mesh.material.clone()
      blade.color.setHex(0xffbd58)
      blade.transparent = true
      blade.depthWrite = false
      blade.opacity = 0.37
      blade.userData.pgTheme = true
      mesh.material = blade
      mesh.scale.set(0.35, 1, 0.18)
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
        float nearEye=nearPool*(1.-smoothstep(6.,16.,range));
        vec2 p=frameWorld.xz+frameWorld.y*.31;
        float glimmer=sin(p.x*3.+sin(p.y*2.-tide*.71)+tide*.55)+sin(p.y*3.4-p.x*.8+tide*.58);
        float caustic=pow(max(0.,1.-abs(glimmer)*1.7),4.);
        outgoingLight+=nearEye*vec3(.012,.115,.17)*(.12+.68*rim+.32*caustic);
        diffuseColor.a*=mix(1.,(.22+rim*.35)*smoothstep(.6,2.5,range),nearEye);
        #include <opaque_fragment>`,
        )
    }
    mesh.material = glass
  }
}
