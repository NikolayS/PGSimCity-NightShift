import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { random as rand, sign, texture, surface, elephant, offices, makeStreet } from './materials'
import { addCars } from './cars'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { cases, cars } from './shift'

const pi = Math.PI,
  half = pi / 2
const metal = 0x526071,
  dark = 0x1d2734,
  concrete = 0x617182,
  ice = 0x6cdaff,
  gold = 0xff9c3d
const glow = (color: number, power = 1) => new T.Color(color).multiplyScalar(power)

class Batch {
  base = new T.Matrix4()
  items: { matrix: T.Matrix4; color: T.Color }[] = []
  frame(x = 0, z = 0, face = 0) {
    this.base.makeRotationY(face * half).setPosition(x, 0, z)
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    power = 0,
    angle = 0,
  ) {
    const mat = new T.Matrix4()
      .makeRotationZ(angle)
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z)
    const c = glow(color, power || 1)
    // Non-emitting surfaces are encoded with a negative red channel for the building shader.
    if (!power) c.r = -c.r - 0.001
    this.items.push({ matrix: mat.premultiply(this.base), color: c })
  }
  finish(parent: T.Object3D, mat: T.Material) {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(), mat, this.items.length)
    this.items.forEach((v, i) => {
      mesh.setMatrixAt(i, v.matrix)
      mesh.setColorAt(i, v.color)
    })
    parent.add(mesh)
    this.items.length = 0
    return mesh
  }
}

function detailMaterial(paving: T.Texture, light: T.Texture) {
  return new T.ShaderMaterial({
    uniforms: { concrete: { value: paving }, lightGrid: { value: light } },
    vertexShader: `
      varying vec3 albedo, pos, norm;
      void main(){
        mat4 m=modelMatrix*instanceMatrix;
        albedo=instanceColor;
        pos=(m*vec4(position,1.)).xyz;
        norm=normalize(mat3(m)*normal);
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      uniform sampler2D concrete,lightGrid;
      varying vec3 albedo, pos, norm;
      void main(){
        vec3 c=albedo;
        float d=distance(cameraPosition,pos);
        if(c.r<0.){
          c.r=-c.r-.001;
          vec2 uv=abs(norm.y)>.5?pos.xz:vec2(abs(norm.x)>.5?pos.z:pos.x,pos.y);
          vec3 grain=texture2D(concrete,uv*.195).rgb;
          vec3 l=texture2D(lightGrid,pos.xz/144.+.5).rgb;
          float sky=.55+dot(norm,vec3(.13,.31,.08));
          vec3 ambient=vec3(.16,.29,.46)*sky;
          float ao=.46+.54*smoothstep(0.,1.,pos.y);
          float rim=pow(1.-abs(dot(norm,normalize(cameraPosition-pos))),4.);
          c*=ao*(ambient+l*1.35*exp(-abs(pos.y-2.)*.19))*(.36+grain*3.);
          c+=rim*vec3(.03,.07,.11)*sky;
        }
        float fog=1.-exp(-.000094*d*d);
        gl_FragColor=vec4(mix(c,vec3(.029,.091,.195),fog),1.);
      }`,
  })
}

export async function buildCity(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: location.search.includes('film'),
  })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(68, 1, 0.055, 500)
  camera.rotation.order = 'YXZ'
  scene.fog = new T.FogExp2(0x30547a, 0.009)
  scene.background = new T.Color(0x39658a)
  const loader = new T.TextureLoader()
  const [road, normal, stone, dusk] = await Promise.all(
    ['asphalt', 'asphalt-normal', 'concrete', 'dusk'].map((f) => loader.loadAsync('./' + f + '.jpg')),
  )
  road.colorSpace = stone.colorSpace = dusk.colorSpace = T.SRGBColorSpace
  for (const t of [road, normal, stone]) {
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 4
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(365, 48, 32),
    new T.MeshBasicMaterial({ map: dusk, color: 0x36659a, fog: false, side: T.BackSide }),
  )
  scene.add(sky)
  const lamps = surface(1024, 1024)
  lamps.translate(512, 512)
  lamps.scale(1024 / 144, -1024 / 144)
  lamps.globalCompositeOperation = 'lighter'
  function spill(x: number, z: number, r: number, col: number, intensity = 1) {
    const c = '#' + col.toString(16).padStart(6, '0')
    const g = lamps.createRadialGradient(x, z, 0, x, z, r)
    g.addColorStop(0, c)
    g.addColorStop(0.35, c + '7a')
    g.addColorStop(1, c + '00')
    lamps.fillStyle = g
    lamps.globalAlpha = intensity
    lamps.fillRect(x - r, z - r, 2 * r, 2 * r)
  }
  const light = texture(lamps)
  const detail = detailMaterial(stone, light)
  const { plane: street, clock } = makeStreet(road, normal, stone, light)
  scene.add(street)
  const b = new Batch()
  const box = b.box.bind(b)
  const unit = new T.PlaneGeometry()
  const graphics = new Map<string, T.MeshBasicMaterial>()
  function poster(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    face: number,
    id: string,
    create: () => T.Texture,
    power = 1,
  ) {
    if (!graphics.has(id))
      graphics.set(id, new T.MeshBasicMaterial({ map: create(), color: glow(0xffffff, power) }))
    const mesh = new T.Mesh(unit, graphics.get(id))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, 1)
    mesh.rotation.y = face * half
    scene.add(mesh)
    return mesh
  }
  const panes = [offices(0), offices(1), offices(2)]
  const glass = new T.BoxGeometry()
  // Set a constant floor height on towers with different footprints.
  const towerMat = new T.ShaderMaterial({
    uniforms: { a: { value: panes[0] }, b: { value: panes[1] }, c: { value: panes[2] } },
    vertexShader: `
      varying vec2 u;
      varying vec3 spec,world;
      void main(){
        spec=instanceColor;
        vec3 bounds=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        u=uv*vec2(abs(normal.x)>.5?bounds.z:bounds.x,bounds.y)/vec2(23.,47.);
        world=(instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      varying vec2 u;
      varying vec3 spec,world;
      uniform sampler2D a,b,c;
      void main(){
        vec2 uv=fract(u+spec.g);
        vec3 v=spec.r<.5?texture2D(a,uv).rgb:(spec.r<1.5?texture2D(b,uv).rgb:texture2D(c,uv).rgb);
        float d=distance(world,cameraPosition);
        v=v*spec.b*vec3(.76,.91,1.)+vec3(.001,.004,.009);
        v+=vec3(.022,.067,.116)*pow(1.-abs(dot(normalize(cross(dFdx(world),dFdy(world))),normalize(world-cameraPosition))),5.);
        gl_FragColor=vec4(mix(v,vec3(.029,.091,.195),1.-exp(-.000083*d*d)),1.);
      }`,
  })
  const towers = new T.InstancedMesh(glass, towerMat, 320)
  towers.count = 0
  scene.add(towers)
  function tower(x: number, z: number, y: number, w: number, d: number, h: number, style: number) {
    const i = towers.count++
    towers.setMatrixAt(i, new T.Matrix4().makeScale(w, h, d).setPosition(x, y + h / 2, z))
    towers.setColorAt(i, new T.Color(style, rand(), 0.5 + rand() * 1.15))
    b.frame(x, z)
    box(0, y + h, 0, w + 0.25, 0.65, d + 0.25, metal)
    box(0, y + h + 0.8, 0, w * 0.65, 1.5, d * 0.65, dark)
    box(0, y + h + 3, 0, 0.16, 7, 0.16, metal)
    box(0, y + h + 6.6, 0, 0.22, 0.24, 0.22, 0xff2610, 5)
    if (Math.abs(x) + Math.abs(z) > 115) return
    for (let j = -1; j <= 1; j += 2)
      for (let k = -1; k <= 1; k += 2) {
        box((j * w) / 2, y + h / 2, (k * d) / 2, 0.48, h, 0.48, metal)
        if (style === 1) box(j * (w / 2 + 0.25), y + h / 2, (k * d) / 2, 0.054, h, 0.16, ice, 1.8)
      }
    for (let f = 6; f < h; f += 12) box(0, y + f, 0, w + 0.12, 0.36, d + 0.12, dark)
  }
  for (let i = -6; i <= 6; i++)
    for (let j = -6; j <= 6; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) < 4) continue
      tower(
        i * 23 + rand() * 6,
        j * 23 + rand() * 6,
        0,
        12 + rand() * 10,
        13 + rand() * 10,
        25 + rand() * 92,
        Math.floor(rand() * 3),
      )
    }
  const streets = [
    'BUFFER POOL',
    'POSTMASTER',
    'CHECKPOINT',
    'STORAGE',
    'B–TREE',
    'REPLICATION',
    'SHARED MEMORY',
    'QUERY LAB',
    'WAL ARCHIVE',
    'BACKEND ROW',
    'VACUUM YARD',
    'STANDBY PIER',
  ]
  const shades = [
    '#8ce1ff',
    '#c9ecff',
    '#ff7dbb',
    '#72f7a4',
    '#52ffed',
    '#ff8133',
    '#a0cef7',
    '#51eaff',
    '#ffb547',
    '#ff4135',
    '#c283ff',
    '#ff8242',
  ]
  const tint = (i: number) => parseInt(shades[i].slice(1), 16)
  let count = 0
  for (const x of [-72, -24, 24, 72])
    for (const z of [-72, -24, 24, 72]) {
      b.frame(x, z)
      box(0, 3.6, 0, 28, 7.2, 28, dark)
      box(0, 6.8, 0, 29, 0.6, 29, concrete)
      tower(x, z, 7, 27, 27, 13 + rand() * 8, 2)
      tower(x, z, 19, 20 + rand() * 6, 20 + rand() * 6, 17 + rand() * 49, count++ % 3)
      for (let f = 0; f < 4; f++) {
        const sin = Math.round(Math.sin(f * half)),
          cos = Math.round(Math.cos(f * half))
        const X = x + sin * 14,
          Z = z + cos * 14
        if (Math.abs(X) > 61 || Math.abs(Z) > 61) continue
        b.frame(X, Z, f)
        const quest = cases.findIndex((s) => Math.hypot(s.x - X, s.z - Z) < 14.4 && (s.face + 4) % 4 === f)
        const num = quest >= 0 ? [9, 10, 7, 8, 11][quest] : Math.floor(rand() * 7)
        const color = tint(num)
        function board(
          px: number,
          y: number,
          pz: number,
          w: number,
          h: number,
          id: string,
          make: () => T.Texture,
          power = 1,
        ) {
          poster(X + px * cos + pz * sin, y, Z + pz * cos - px * sin, w, h, f, id, make, power)
        }
        // Recessed shopfronts, beams, rain canopies, drain pipes and service shutters.
        for (let k = -12; k <= 12; k += 4) {
          box(k, 2.04, 0.075, 3.9, 4.08, 0.14, 0x101b27)
          board(k, 2.07, 0.16, 3.82, 3.74, 'bay' + num, () => bay(color), 1.27)
          for (const u of [-1.94, 0, 1.94]) box(k + u, 2, 0.22, 0.09, 4, 0.1, dark)
          box(k, 3.13, 0.23, 4, 0.088, 0.13, metal)
          box(k, 0.17, 0.25, 4, 0.34, 0.27, dark)
          box(k, 3.78, 0.4, 3.36, 0.044, 0.07, color, 1.95)
          if (k % 8 === 0) {
            box(k, 2.03, 0.43, 0.5, 4.06, 0.66, concrete)
            box(k, 2.25, 0.78, 0.083, 3.48, 0.03, color, 1.65)
            box(k, 4.16, 0.97, 0.07, 0.28, 2.05, metal)
            spill(X + k * cos + sin * 1.4, Z - k * sin + cos * 1.4, 6, color, 0.78)
          }
        }
        box(0, 4.18, 0.95, 28, 0.36, 2.02, dark)
        box(0, 4.21, 1.985, 28, 0.078, 0.045, color, 2.5)
        box(0, 5.46, 0.31, 26, 1.78, 0.31, metal)
        board(0, 5.45, 0.48, 15, 1.73, 'sign' + num, () => sign(streets[num], 8.65, shades[num]), 1.46)
        for (let side = -1; side <= 1; side += 2) {
          for (let i = 0; i < 7; i++) box(side * 10.24, 4.81 + i * 0.206, 0.5, 4.84, 0.093, 0.12, dark)
          box(side * 13.2, 4, 0.48, 0.21, 8, 0.4, metal)
          for (let y = 1; y < 8; y += 1.5) box(side * 13.2, y, 0.48, 0.29, 0.14, 0.5, dark)
        }
        if (quest >= 0) {
          const lines = ['LOCK', 'VACUUM', 'QUERY', 'WAL', 'REPLAY']
          box(0, 11.95, -0.08, 16.3, 7.32, 0.99, dark)
          board(
            0,
            12,
            0.45,
            16,
            7,
            'q' + num,
            () =>
              sign(
                lines[quest],
                2.28,
                shades[num],
                '#080d17',
                '0' + (quest + 1) + '   /   ' + streets[num],
              ),
            2.7,
          )
        }
      }
    }
  function bay(col: number) {
    const c = surface(512, 512)
    c.fillStyle = '#081626'
    c.fillRect(0, 0, 512, 512)
    const hue = '#' + col.toString(16).padStart(6, '0')
    const g = c.createLinearGradient(0, 0, 0, 512)
    g.addColorStop(0, hue)
    g.addColorStop(0.45, '#05182b')
    g.addColorStop(1, hue + '7b')
    c.fillStyle = g
    c.globalAlpha = 0.64
    c.fillRect(0, 0, 512, 512)
    c.globalAlpha = 1
    for (let x = 8; x < 512; x += 95) {
      c.fillStyle = '#02070c'
      c.fillRect(x, 112, 82, 306)
      for (let y = 119; y < 410; y += 14) {
        c.fillStyle = '#18232e'
        c.fillRect(x + 3, y, 76, 10)
        c.fillStyle = rand() > 0.5 ? hue : '#ddffff'
        for (let l = 0; l < 4; l++) if (rand() > 0.46) c.fillRect(x + 8 + l * 7, y + 4, 4, 3)
      }
    }
    for (let i = 0; i < 6; i++) {
      c.fillStyle = '#a2f7ff77'
      c.fillRect(i * 94, 52, 64, 7)
      c.fillStyle = '#fff1'
      c.fillRect(rand() * 512, 0, rand() * 40, 512)
    }
    return texture(c)
  }
  // Projecting sign on the corner of Backend Row.
  b.frame(6.56, 18)
  box(0, 10.65, 0, 6.36, 7.93, 0.5, dark)
  for (const y of [7, 14.3]) box(1.61, y, 0, 8.91, 0.16, 0.38, metal)
  for (const x of [-3.12, 3.12]) box(x, 10.65, 0.27, 0.049, 7.84, 0.03, ice, 2)
  poster(6.56, 11.3, 18.27, 6.14, 6.14, 0, 'elephant', elephant, 1.8)
  poster(6.56, 7.55, 18.27, 6.14, 1.43, 0, 'slonik', () => sign('POSTGRES', 4.3, '#65c5ff'), 1.38)
  spill(6, 18, 14, 0x238aff, 0.94)
  const terminalLights: T.MeshBasicMaterial[] = []
  const indicators: { panel: T.MeshBasicMaterial; alert: T.Texture; ok: T.Texture }[] = []
  for (const [i, q] of cases.entries()) {
    b.frame(q.x, q.z, q.face)
    box(0, 1.25, 0, 1.32, 2.5, 0.66, dark)
    box(0, 0.14, 0, 1.56, 0.28, 0.87, metal)
    box(0, 1.54, 0.34, 1.22, 1.05, 0.043, metal)
    box(0, 1.02, 0.49, 1.22, 0.12, 0.38, dark)
    box(0, 1.04, 0.69, 0.89, 0.032, 0.03, q.color, 2)
    for (let j = 0; j < 9; j++) box(0, 0.41 + j * 0.047, 0.35, 0.87, 0.024, 0.03, metal)
    const m = new T.MeshBasicMaterial({ color: glow(q.color, 3) })
    terminalLights.push(m)
    const cap = new T.Mesh(new T.BoxGeometry(1.43, 0.128, 0.76), m)
    cap.position.set(q.x, 2.47, q.z)
    cap.rotation.y = q.face * half
    scene.add(cap)
    poster(
      q.x + Math.sin(q.face * half) * 0.37,
      1.54,
      q.z + Math.cos(q.face * half) * 0.37,
      1.1,
      0.93,
      q.face,
      'term' + i,
      () =>
        sign('0' + (i + 1), 1.18, '#' + q.color.toString(16).padStart(6, '0'), '#031423', 'DBA  /  ACCESS'),
      2.65,
    )
    const label = sign(q.alarm.toUpperCase(), 6.4, '#ffb049', '#150e07')
    const status = poster(
      q.x + Math.sin(q.face * half) * 0.38,
      2.212,
      q.z + Math.cos(q.face * half) * 0.38,
      1.14,
      0.178,
      q.face,
      'indicator' + i,
      () => label,
      1.64,
    )
    indicators.push({ panel: status.material!, alert: label, ok: sign('ONLINE', 6.4, '#5cffb6') })
    spill(q.x, q.z, 4.4, q.color)
  }

  const lampHalo = surface(128, 128)
  const grad = lampHalo.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#ffffffff')
  grad.addColorStop(0.08, '#ffffff83')
  grad.addColorStop(0.3, '#ffffff28')
  grad.addColorStop(1, '#ffffff00')
  lampHalo.fillStyle = grad
  lampHalo.fillRect(0, 0, 128, 128)
  const haloTexture = texture(lampHalo)
  function halo(x: number, y: number, z: number, color: number, size: number) {
    const m = new T.SpriteMaterial({
      map: haloTexture,
      color,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      opacity: 0.46,
    })
    const s = new T.Sprite(m)
    s.position.set(x, y, z)
    s.scale.setScalar(size)
    scene.add(s)
  }
  for (let a = -48; a <= 48; a += 48)
    for (let f = 0; f <= 1; f++)
      for (const side of [-1, 1]) {
        for (const k of [-36, -12, 12, 36]) {
          const x = f ? k : a + side * 6.17,
            z = f ? a + side * 6.17 : k
          b.frame(x, z, f ? -side + 1 : -side)
          box(0, 2.73, 0, 0.118, 5.46, 0.118, metal)
          box(0, 0.45, 0, 0.28, 0.9, 0.28, dark)
          box(0, 5.46, 0.81, 0.102, 0.09, 1.79, metal)
          box(0, 5.42, 1.74, 0.51, 0.155, 1.01, dark)
          const warm = side > 0 !== Boolean(f)
          const color = warm ? 0xffbb72 : 0xabedff
          box(0, 5.33, 1.74, 0.41, 0.054, 0.91, color, 5.4)
          const lx = x + (f ? 0 : -side * 1.74),
            lz = z + (f ? -side * 1.74 : 0)
          halo(lx, 5.24, lz, color, 4.3)
          spill(lx, lz, 7.1, color, 0.93)
          if (k * side > 0) {
            box(0, 3.34, 1.42, 0.1, 0.135, 3.12, dark)
            box(0, 3.4, 2.86, 0.32, 1.03, 0.42, dark)
            for (let h = 0; h < 3; h++) {
              const on = h === (f ? 0 : 2)
              box(
                0,
                3.71 - h * 0.3,
                2.86,
                0.36,
                0.164,
                0.18,
                on ? (f ? 0xff200b : 0x00ff96) : 0x454749,
                on ? 4 : 0,
              )
            }
          }
          for (let i = -2; i <= 2; i++)
            if (i !== 0) {
              box(i * 2.18, 0.37, 0, 0.155, 0.74, 0.155, metal)
              box(i * 2.18, 0.63, 0, 0.16, 0.049, 0.16, color, 1)
            }
        }
      }

  // Overhead rail and utility lines leave the crossings clear at street level.
  b.frame()
  for (const z of [-48, 0, 48]) {
    box(0, 7.16, z, 245, 0.48, 4.58, concrete)
    for (const s of [-1, 1]) {
      box(0, 7.16, z + s * 2.34, 245, 0.87, 0.16, dark)
      box(0, 7.23, z + s * 2.44, 245, 0.066, 0.055, z === 0 ? gold : ice, 2.1)
      box(0, 7.98, z + s * 2.1, 245, 0.064, 0.073, metal)
      for (let j = -82; j <= 82; j += 2) box(j, 7.6, z + s * 2.1, 0.055, 0.8, 0.055, metal)
    }
    for (let j = -80; j <= 80; j += 16) {
      if (j % 48 === 0) continue
      box(j, 3.44, z, 0.79, 6.88, 1.48, concrete)
      box(j, 6.46, z, 1.29, 0.74, 4.39, dark)
      box(j, 3.45, z, 0.85, 0.25, 1.51, gold, 1.81)
      box(j - 3, 6.83, z, 0.49, 0.08, 2.3, ice, 3)
      spill(j - 3, z, 5, ice, 0.7)
    }
  }
  const rail = new T.Group()
  scene.add(rail)
  const train = new Batch(),
    trainBox = train.box.bind(train)
  for (let j = -2; j <= 2; j++) {
    train.frame(j * 12.3, 0)
    trainBox(0, 8.98, 0, 12, 2.59, 2.68, 0xd8e7ee)
    trainBox(0, 10.35, 0, 11.79, 0.26, 2.43, metal)
    trainBox(0, 8.37, 0, 12.02, 0.18, 2.76, gold, 2)
    trainBox(0, 9.32, 0, 12.04, 1.28, 2.76, dark)
    for (let k = -5; k <= 5; k++) {
      trainBox(k, 9.37, 0, 0.8, 0.88, 2.8, rand() > 0.33 ? 0xffcd84 : 0xe5edf5, 1.42)
      trainBox(k, 9.06, 0, 0.76, 0.22, 2.82, metal)
    }
  }
  train.finish(rail, detail)
  const cables: number[] = []
  for (const z of [32, -11, -31, 18])
    for (let j = 0; j < 5; j++) {
      const a = rand() * 4,
        slack = 1.23 + rand() * 0.68
      const y = (k: number) => 14 + a + 1.7 * k - Math.sin(k * pi) * slack
      for (let i = 0; i < 28; i++)
        cables.push(
          -10 + (i * 20) / 28,
          y(i / 28),
          z + i * 0.04 + a,
          -10 + ((i + 1) * 20) / 28,
          y((i + 1) / 28),
          z + (i + 1) * 0.04 + a,
        )
    }
  const wire = new T.BufferGeometry()
  wire.setAttribute('position', new T.Float32BufferAttribute(cables, 3))
  scene.add(new T.LineSegments(wire, new T.LineBasicMaterial({ color: 0x0a1221 })))

  addCars(scene)
  for (const [x, z, f] of cars) {
    const dir = f === 0 ? 1 : -1
    spill(x, z + dir * 2.75, 3.9, 0x9adfff, 0.83)
    spill(x, z - dir * 2.55, 3, 0xff240c, 0.9)
  }
  for (let a = -48; a <= 48; a += 48) {
    for (const s of [-1, 1]) {
      for (const f of [0, 1]) {
        b.frame(f ? s * 57 : a, f ? a : s * 57, f ? -s : 1 + s)
        for (let i = -3; i <= 3; i++) {
          box(i * 2.18, 0.55, 0, 1.92, 1.1, 0.72, metal)
          box(i * 2.18, 0.86, 0, 1.92, 0.175, 0.73, gold, 1.2)
          box(i * 2.18, 1.18, 0, 0.21, 0.17, 0.21, gold, 4)
        }
      }
    }
  }
  const vents = [
    [-4.8, 33.5],
    [5.1, 12],
    [-5, 5],
    [-43.1, -13],
    [43.1, 28],
    [20, -52.9],
    [-30, -4.8],
    [4.94, -33],
  ]
  const mist = surface(256, 256)
  for (let k = 0; k < 500; k++) {
    const x = rand() * 196 + 30,
      y = rand() * 196 + 30,
      strength = Math.max(0, 1 - Math.hypot(x - 128, y - 128) / 106)
    const gradient = mist.createRadialGradient(x, y, 0, x, y, 8 + rand() * 26)
    gradient.addColorStop(0, 'rgba(214,240,255,' + strength * 0.29 + ')')
    gradient.addColorStop(1, 'rgba(157,222,255,0)')
    mist.fillStyle = gradient
    mist.fillRect(x - 35, y - 35, 70, 70)
  }
  const smoke = texture(mist),
    puffs: T.Sprite[] = []
  for (const [x, z] of vents) {
    b.frame(x, z)
    box(0, 0.014, 0, 0.78, 0.024, 1.34, dark)
    for (let j = -6; j <= 6; j++) box(0, 0.028, j * 0.095, 0.75, 0.026, 0.047, metal)
    for (let j = 0; j < 6; j++) {
      const s = new T.Sprite(
        new T.SpriteMaterial({
          map: smoke,
          blending: T.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      )
      puffs.push(s)
      scene.add(s)
    }
  }
  b.finish(scene, detail)
  light.needsUpdate = true
  const rainGeo = new T.BufferGeometry()
  const coords: number[] = []
  for (let i = 0; i < 6600; i++) {
    const x = rand() * 40 - 20,
      y = rand() * 22,
      z = rand() * 40 - 20,
      l = 0.07 + rand() * 0.22
    coords.push(x, y, z, x + l * 0.09, y - l, z)
  }
  rainGeo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  const rainMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      uniform float time;
      varying float alpha;
      void main(){
        vec3 p=position;
        p.xz=mod(p.xz-cameraPosition.xz+20.+vec2(time*1.3,0.),40.)-20.;
        p.y=mod(p.y-time*15.,22.)-2.;
        alpha=.105*smoothstep(0.,2.,length(p.xz))*(1.-smoothstep(5.,19.,length(p.xz)));
        gl_Position=projectionMatrix*viewMatrix*vec4(p+cameraPosition,1.);
      }`,
    fragmentShader: 'varying float alpha; void main(){gl_FragColor=vec4(.35,.68,1.,alpha);}',
  })
  const rain = new T.LineSegments(rainGeo, rainMat)
  rain.frustumCulled = false
  scene.add(rain)

  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.295, 0.31, 1.01)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  const grade = new ShaderPass({
    ...FXAAShader,
    fragmentShader: FXAAShader.fragmentShader.replace(
      'gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );',
      `
      vec3 c=ApplyFXAA(tDiffuse,resolution.xy,vUv).rgb;
      vec2 p=vUv-.5;
      float grain=fract(sin(dot(gl_FragCoord.xy,vec2(78.23,41.54)))*14234.74);
      c=clamp((c-.11)*1.135+.039,0.,1.);
      c*=1.-.86*dot(p,p);
      gl_FragColor=vec4(c+(grain-.5)*.024,1.);`,
    ),
  })
  composer.addPass(grade)
  let scale = 1
  function resize(quality = scale) {
    scale = quality
    const w = innerWidth,
      h = innerHeight
    const ratio = Math.min(devicePixelRatio, Math.sqrt(2304000 / (w * h))) * scale
    renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false)
    grade.uniforms.resolution.value.set(1 / (w * ratio), 1 / (h * ratio))
    composer.setSize(Math.round(w * ratio), Math.round(h * ratio))
    street.getRenderTarget().setSize(Math.round(w * ratio * 0.63), Math.round(h * ratio * 0.63))
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  addEventListener('resize', () => resize())
  function render(t: number, count = 0) {
    rainMat.uniforms.time.value = clock.value = t
    rail.position.x = ((t * 10 + 82) % 212) - 106
    for (let i = 0; i < cases.length; i++)
      terminalLights[i].color
        .setHex(i < count ? 0x5cffb6 : cases[i].color)
        .multiplyScalar(i === count ? 4 + 2 * Math.sin(t * 5) : 2)
    for (let i = 0; i < indicators.length; i++) {
      const light = indicators[i]
      light.panel.map = i < count ? light.ok : light.alert
    }
    for (let i = 0; i < puffs.length; i++) {
      const s = puffs[i],
        v = vents[Math.floor(i / 6)],
        a = (t * 0.33 + i / 6) % 1
      s.position.set(v[0] + a * 0.7 + 0.125 * Math.sin(i + t), a * 2.96, v[1] + a * 0.32)
      s.material.rotation = i * 2.1 + a
      s.scale.set(1.42 + 3.15 * a, 2.15 + 3.44 * a, 1)
      s.material.opacity = 0.109 * Math.sin(a * Math.PI) * (1 - a)
    }
    sky.position.copy(camera.position)
    composer.render()
  }
  return { camera, render, resize, renderer }
}
