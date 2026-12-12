// Offline lens for trailer recording. The public game does not include this module.
import * as T from 'three'
import type { RendererApi } from '../upstream/src/engine/renderer'
import type { CollisionWorld } from '../upstream/src/engine/collision'

export function createLens(gfx: RendererApi, collision: CollisionWorld) {
  const { camera, scene, renderer } = gfx
  const size = renderer.getDrawingBufferSize(new T.Vector2())
  const { x: w, y: h } = size
  const history = new T.FramebufferTexture(w, h)
  const picture = new T.FramebufferTexture(w, h)
  picture.magFilter = picture.minFilter = T.LinearFilter
  const target = new T.WebGLRenderTarget(w, h, { depthTexture: new T.DepthTexture(w, h) })
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide })
  const screen = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const mat = new T.ShaderMaterial({
    uniforms: {
      frame: { value: picture },
      history: { value: history },
      sampleIndex: { value: 1 },
      depthMap: { value: target.depthTexture },
      lens: { value: new T.Vector4() },
      pixel: { value: new T.Vector2(1 / w, 1 / h) },
      clock: { value: 0 },
    },
    vertexShader: `varying vec2 st;
    void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `uniform sampler2D frame,depthMap,history; uniform float sampleIndex;
    varying vec2 st;
    uniform vec4 lens;
    uniform vec2 pixel;
    uniform float clock;
    float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
    float rangeAt(vec2 p){
      float d=texture2D(depthMap,p).r;
      return lens.x*lens.y/(lens.y-d*(lens.y-lens.x));
    }
    void main(){
      vec2 uv=st;
      float z=rangeAt(uv);
      float coc=clamp(abs(1.-lens.z/z)*lens.w,0.,.014);
      float noise=hash(gl_FragCoord.xy+clock);
      vec3 c=texture2D(frame,uv).rgb;
      if(coc>.0005){
        vec2 rot=vec2(cos(noise*6.283),sin(noise*6.283));
        const mat2 phi=mat2(-.737369,.67549,-.67549,-.737369);
        vec3 total=c*c;
        float count=1.;
        for(int i=0;i<28;i++){
          rot=phi*rot;
          vec2 sampleAt=uv+rot*vec2(pixel.x/pixel.y,1.)*sqrt((float(i)+.5)/28.)*coc;
          vec3 col=texture2D(frame,sampleAt).rgb;
          float gain=1.+5.*pow(max(col.r,max(col.g,col.b)),5.);
          float v=rangeAt(sampleAt);
          if(z>lens.z && v<lens.z*1.03)gain*=.04;
          total+=col*col*gain; count+=gain;
        }
        c=sqrt(total/count);
      }
      // A soft shoulder keeps the details in the bright signs.
      c=(c-.29)*1.085+.29;
      c+=vec3(-.006,.006,.011)*(1.-c);
      c*=1.-.61*dot(uv-.5,uv-.5);
      // Accumulate genuine sub-frame views in approximately linear light.
      c=clamp(c+(noise-.5)*.022,0.,1.);
      if(sampleIndex>1.){
        vec3 h=texture2D(history,st).rgb;
        c=sqrt(mix(h*h,c*c,1./sampleIndex));
      }
      gl_FragColor=vec4(c,1.);
    }`,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat)
  quad.frustumCulled = false
  screen.add(quad)
  const check = new T.ShaderMaterial({
    uniforms: mat.uniforms,
    vertexShader: mat.vertexShader,
    fragmentShader: `uniform sampler2D depthMap;uniform vec4 lens;varying vec2 st;
      void main(){
       float d=texture2D(depthMap,st).r;
       float z=lens.x*lens.y/(lens.y-d*(lens.y-lens.x));
       gl_FragColor=vec4(z<.37?1.:0.,0.,0.,1.);
      }`,
  })
  const scan = new T.WebGLRenderTarget(48, 27)
  const pixels = new Uint8Array(48 * 27 * 4)
  const excluded: T.Object3D[] = []
  const geometry = collision.debugMesh().geometry
  const lines = geometry.getAttribute('position').array
  const boxes: T.Box3[] = []
  for (let k = 0; k < lines.length; k += 72)
    boxes.push(
      new T.Box3(
        new T.Vector3().fromArray(lines, k),
        new T.Vector3(lines[k + 3], lines[k + 25], lines[k + 11]),
      ).expandByScalar(0.23),
    )
  geometry.dispose()
  const prev = new T.Vector3(),
    ray = new T.Ray(),
    hit = new T.Vector3()
  let shot = ''
  return (id: string, t: number, focus: number, blur: number, validate = false, sample = 0) => {
    // Sweep the camera's centre against the expanded solids on every continuous take.
    const p = camera.position
    if (shot !== id) {
      shot = id
      prev.copy(p)
    }
    const len = p.distanceTo(prev)
    ray.origin.copy(prev)
    ray.direction.subVectors(p, prev).normalize()
    for (const b of boxes) {
      if (b.containsPoint(p) || (len > 0 && ray.intersectBox(b, hit) && hit.distanceTo(prev) < len))
        throw Error(
          'Camera entered solid at ' + [id, t, p.toArray(), b.min.toArray(), b.max.toArray()].join(' '),
        )
    }
    prev.copy(p)
    renderer.copyFramebufferToTexture(picture)
    mat.uniforms.lens.value.set(camera.near, camera.far, focus, blur)
    mat.uniforms.clock.value = t * 24
    mat.uniforms.sampleIndex.value = sample
    // Transparent glass, weather and reflection helpers do not define focus.
    scene.traverseVisible((o) => {
      if (
        (o instanceof T.Mesh &&
          (o.material.transparent || o.material.depthWrite === false || 'isReflector' in o)) ||
        o instanceof T.Line ||
        o instanceof T.Points ||
        o instanceof T.Sprite
      ) {
        excluded.push(o)
        o.visible = false
      }
    })
    scene.overrideMaterial = depth
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    scene.overrideMaterial = null
    for (const o of excluded) o.visible = true
    excluded.length = 0
    if (validate) {
      quad.material = check
      renderer.setRenderTarget(scan)
      renderer.render(screen, ortho)
      renderer.readRenderTargetPixels(scan, 0, 0, 48, 27, pixels)
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i]) throw Error('Occluded lens at ' + id + ' ' + t)
      quad.material = mat
    }
    renderer.setRenderTarget(null)
    renderer.render(screen, ortho)
    if (sample) renderer.copyFramebufferToTexture(history)
  }
}
