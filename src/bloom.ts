import * as T from 'three'
import type { RendererApi } from '../upstream/src/engine/renderer'

// Auto has a dedicated night pass. Downsample highlights once, then use the
// GPU's mip chain for the different halo radii. Finish haze and tone mapping
// in a single screen draw. Ultra retains PGSimCity's full cinematic pipeline.
export function streetBloom({ renderer, scene, camera }: RendererApi) {
  const options = { type: T.HalfFloatType }
  const hdr = new T.WebGLRenderTarget(1, 1, options)
  const light = new T.WebGLRenderTarget(1, 1, {
    ...options,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const vertexShader = 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}'
  const uniforms = { city: { value: hdr.texture }, glow: { value: light.texture } }
  const extract = new T.ShaderMaterial({
    vertexShader,
    uniforms,
    depthWrite: false,
    depthTest: false,
    fragmentShader: `
    varying vec2 st;
    uniform sampler2D city;
    void main(){
      vec3 c=texture2D(city,st).rgb;
      float l=dot(c,vec3(.2126,.7152,.0722));
      gl_FragColor=vec4(min(c,vec3(2.2))*smoothstep(.78,1.32,l),1.);
    }`,
  })
  const finish = new T.ShaderMaterial({
    vertexShader,
    uniforms,
    depthWrite: false,
    depthTest: false,
    fragmentShader: `
    varying vec2 st;
    uniform sampler2D city,glow;
    void main(){
      vec3 c=texture2D(city,st).rgb;
      c+=textureLod(glow,st,1.6).rgb*.14;
      c+=textureLod(glow,st,2.9).rgb*.19;
      c+=textureLod(glow,st,4.2).rgb*.18;
      c+=textureLod(glow,st,5.5).rgb*.15;
      vec2 d=st-.5;
      gl_FragColor=vec4(c*(1.04-.49*dot(d,d)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), extract)
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  screen.frustumCulled = false
  const size = new T.Vector2()
  return () => {
    renderer.info.reset()
    renderer.getDrawingBufferSize(size)
    hdr.setSize(size.x, size.y)
    light.setSize(Math.max(1, size.x >> 1), Math.max(1, size.y >> 1))
    renderer.setRenderTarget(hdr)
    renderer.render(scene, camera)
    screen.material = extract
    renderer.setRenderTarget(light)
    renderer.render(screen, flat)
    screen.material = finish
    renderer.setRenderTarget(null)
    renderer.render(screen, flat)
  }
}
