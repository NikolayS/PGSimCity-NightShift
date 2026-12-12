import { mark } from './marks'
import { bottom, shaft } from './descent'
import { poolOptics } from './poolOptics'
import { streetSigns } from './streetSigns'
import { lampMist, reflectionLayer, type Lamp } from './streetLight'
import { reflectionScale } from './performance'
import type { Loader } from './boot'
import { carriageX, railZ } from './rail'
import { railX, deckZ, deckY } from './climb'
import * as T from 'three'
import { makeStreet, marquee, offices, sign, texture, surface, random as rand } from './materials'
import { clearance, sampleOutline } from '../upstream/src/world/slonik'
import { CITY, backendX, backendPid, DISTRICT_BOUNDS } from '../upstream/src/world/layout'
import { N_BACKEND_SLOTS } from '../upstream/src/core/types'
import type { CollisionWorld } from '../upstream/src/engine/collision'
import { makeRng } from '../upstream/src/core/util'
import { cases } from './shift'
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
          vec3 l=texture2D(lightGrid,pos.xz/1200.+.5).rgb;
          float sky=.55+dot(norm,vec3(.13,.31,.08));
          vec3 ambient=vec3(.16,.29,.46)*sky;
          float ao=.46+.54*smoothstep(0.,1.,pos.y);
          float rim=pow(1.-abs(dot(norm,normalize(cameraPosition-pos))),4.);
          c*=ao*(ambient+l*1.35*exp(-abs(pos.y-2.)*.19))*(.36+grain*3.);
          c+=rim*vec3(.03,.07,.11)*sky;
        }
        float fog=1.-exp(-.000005*d*d);
        gl_FragColor=vec4(mix(c,vec3(.013,.039,.095),fog),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

// The same city slab, including the island outline and the central cutout, catches the reflections.
export async function nightlife(
  scene: T.Scene,
  ground: T.Object3D,
  collision: CollisionWorld,
  progress: Loader,
) {
  const plate = ground.getObjectByName('ground.plate') as T.Mesh
  const loader = new T.TextureLoader()
  const images = ['asphalt', 'asphalt-normal', 'concrete', 'dusk']
  let loaded = 0
  await progress.stage('textures', 'Loading street textures')
  const [road, normal, stone, dusk] = await Promise.all(
    images.map(async (f) => {
      const texture = await loader.loadAsync('./' + f + '.jpg')
      progress.report('Textures loaded · ' + ++loaded + ' of ' + images.length)
      return texture
    }),
  )
  await progress.stage('lighting', 'Lighting the streets')
  road.colorSpace = stone.colorSpace = dusk.colorSpace = T.SRGBColorSpace
  for (const t of [road, normal, stone]) {
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 4
  }
  // Read the street shader's repeating rain mask once at shoe scale.
  // The same patch remains wet on the return trip. No GPU reads in play.
  const rainMap = surface(128, 128)
  rainMap.drawImage(stone.image as HTMLImageElement, 0, 0, 128, 128)
  const red = rainMap.getImageData(0, 0, 128, 128).data
  const cell = (v: number) => Math.floor(v * 0.061 * 128) & 127
  const wetAt = (x: number, z: number) => red[(cell(x) + (127 - cell(z)) * 128) * 4] >= 141

  const sky = new T.Mesh(
    new T.SphereGeometry(1510, 48, 32),
    new T.MeshBasicMaterial({ map: dusk, color: 0x4876a2, fog: false, side: T.BackSide }),
  )
  sky.name = 'Night sky'
  scene.add(sky)
  const optics = poolOptics(scene, dusk)
  const basinGroup = scene.getObjectByName('buffer.water')!
  // Preserve the model-owned Raft edges, positions and live reachability
  // colours. Their overview cross section is almost a metre wide at eye level.
  const links = scene.getObjectByName('ha.raft-links')
  if (links instanceof T.InstancedMesh) {
    const m = new T.Matrix4()
    const gauge = new T.Vector3(1, 0.105, 0.105)
    for (let i = 0; i < links.count; i++) {
      links.getMatrixAt(i, m)
      links.setMatrixAt(i, m.scale(gauge))
    }
    links.instanceMatrix.needsUpdate = true
  }

  // Use the deck's original printed plan, cutout and floor labels. Give the
  // separate elevated surface its own expansion joints and wet metal panels.
  const plaza = scene.getObjectByName('shmem.deck.surface')
  if (plaza instanceof T.Mesh && plaza.material instanceof T.MeshStandardMaterial) {
    // PGSimCity places both artwork and text on its overhead map layer.
    // Expose the separate artwork to the player, keeping the text map-only.
    plaza.layers.enable(0)
    plaza.material.userData.pgTheme = true
    plaza.material.onBeforeCompile = (shader) => {
      shader.uniforms.poolRadius = { value: CITY.buf.halfSpan }
      shader.uniforms.alloy = { value: stone }
      shader.uniforms.wetGrain = { value: normal }
      shader.vertexShader =
        'varying vec3 deckCoord;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        deckCoord=(modelMatrix*vec4(position,1.)).xyz;
      `,
        )
      shader.fragmentShader =
        'uniform sampler2D alloy, wetGrain; uniform float poolRadius; varying vec3 deckCoord;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec2 floorPoint=deckCoord.xz;
        vec2 u=floorPoint*vec2(.58,.45);
        vec2 panel=abs(fract(u)-.5);
        vec2 joint=smoothstep(vec2(.49)-fwidth(u),vec2(.50),panel);
        float seam=max(joint.x,joint.y);
        float grain=texture2D(alloy,floorPoint*.18).r;
        vec2 ripples=texture2D(wetGrain,floorPoint*.32).xy-.5;
        vec3 toEye=normalize(cameraPosition-deckCoord);
        float shine=pow(1.-abs(toEye.y),4.);
        float edge=max(abs(floorPoint.x),abs(floorPoint.y))-poolRadius;
        float stripe=1.-smoothstep(.035,.07,abs(edge-1.9));
        float apron=exp(-abs(edge)*.31);
        float gloss=shine*max(0.,1.+2.*ripples.x);
        outgoingLight*=mix(.48,1.35,grain)*(1.-.68*seam);
        outgoingLight+=vec3(.023,.08,.15)*(gloss+.27*grain)*(1.-seam);
        outgoingLight+=vec3(.02,.46,.54)*(stripe*(.51+grain)+apron*.28*gloss);
        #include <opaque_fragment>
      `,
        )
    }
  }
  const lamps = surface(2048, 2048)
  lamps.translate(1024, 1024)
  lamps.scale(2048 / 1200, -2048 / 1200)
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
  detail.name = 'Night architecture'
  const { plane: street, clock, occlusion } = makeStreet(plate.geometry, road, normal, stone, light)
  // Clear the 2 cm approach paving while keeping the original bridge decks and route paint.
  street.name = 'Wet streets'
  street.position.y = 0.031
  street.renderOrder = -10
  street.frustumCulled = false
  scene.add(street)
  // Share a single planar reflection across the elevated district aprons.
  // Bake their transforms into the same frame as ground.plate.
  const aprons = new T.Group()
  for (const zone of ground.children) {
    if (!(zone instanceof T.Mesh) || !zone.name.startsWith('ground.zone.') || zone.name.endsWith('shmem'))
      continue
    const geometry = zone.geometry
      .clone()
      .scale(zone.scale.x, zone.scale.y, 1)
      .translate(zone.position.x, -zone.position.z, zone.position.y - street.position.y)
    const apron = new T.Mesh(geometry, street.material)
    apron.rotation.x = -half
    apron.position.y = 0.012
    aprons.add(apron)
  }
  scene.add(aprons)
  const reflect = street.onBeforeRender.bind(street)
  const mirrorTarget = street.getRenderTarget()
  const fullWidth = mirrorTarget.width,
    fullHeight = mirrorTarget.height
  const bufferSize = new T.Vector2()
  const fallback = (street.material as T.ShaderMaterial).uniforms.fallback
  // Street reflections are already distorted by the normal map. Keep their
  // world-space projection between samples and refresh early on a quick turn.
  // The detailed underground scene and a second reflecting pool never need
  // to be drawn in the asphalt. The main camera still sees all of them.
  let lastMirror = -Infinity,
    full = false
  const lastView = new T.Quaternion(),
    lastEye = new T.Vector3()
  street.onBeforeRender = (...args) => {
    if (fallback.value) return
    const eye = args[2]
    const mirror = street.getReflectionCamera(eye)
    if (!full) {
      // The old texture is mapped in world coordinates, including during a turn.
      if (
        clock.value - lastMirror < 0.041 ||
        (clock.value - lastMirror < 0.09 &&
          lastEye.distanceToSquared(eye.position) < 0.55 &&
          Math.abs(lastView.dot(eye.quaternion)) > 0.996)
      )
        return
      lastMirror = clock.value
      lastView.copy(eye.quaternion)
      lastEye.copy(eye.position)
    }
    // Resize only on a refresh, so a cached reflection is never cleared
    // between draws. Follow the actual drawing buffer, including portrait.
    if (full) mirrorTarget.setSize(fullWidth, fullHeight)
    else {
      args[0].getDrawingBufferSize(bufferSize)
      const scale = reflectionScale(bufferSize.x, bufferSize.y)
      mirrorTarget.setSize(
        Math.max(1, Math.round(bufferSize.x * scale)),
        Math.max(1, Math.round(bufferSize.y * scale)),
      )
    }
    mirror.layers.set(full ? 0 : reflectionLayer)
    aprons.visible = false
    const basinVisible = basinGroup.visible
    basinGroup.visible = false
    // The primary render has just updated all world transforms. Reuse them for
    // the nested mirror pass, including animated doors, pilots and passengers.
    const automatic = scene.matrixWorldAutoUpdate
    scene.matrixWorldAutoUpdate = false
    try {
      reflect(...args)
    } finally {
      scene.matrixWorldAutoUpdate = automatic
      aprons.visible = true
      basinGroup.visible = basinVisible
    }
  }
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
        gl_FragColor=vec4(mix(v,vec3(.013,.039,.095),1.-exp(-.000004*d*d)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const towers = new T.InstancedMesh(glass, towerMat, 900)
  towers.name = 'Office lights'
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
    if (Math.abs(x) + Math.abs(z) > 310) return
    for (let j = -1; j <= 1; j += 2)
      for (let k = -1; k <= 1; k += 2) {
        box((j * w) / 2, y + h / 2, (k * d) / 2, 0.48, h, 0.48, metal)
        if (style === 1) box(j * (w / 2 + 0.25), y + h / 2, (k * d) / 2, 0.054, h, 0.16, ice, 1.8)
      }
    for (let f = 6; f < h; f += 12) box(0, y + f, 0, w + 0.12, 0.36, d + 0.12, dark)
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
  const lampsInAir: Lamp[] = []
  function halo(...lamp: Lamp) {
    lampsInAir.push(lamp)
  }

  // All original buildings remain. Infill only on vacant land outside district
  // footprints, the southern replica, the postmaster, and the client corridor.
  const ring = sampleOutline(24)
  const districts = Object.entries(DISTRICT_BOUNDS).filter(([id]) => id !== 'world')
  const limits = collision.debugMesh()
  const line = limits.geometry.getAttribute('position').array
  const free = (x: number, z: number) => {
    if (
      clearance(ring, x, z) < 23 ||
      (Math.abs(x) < 130 && z < -160 && z > -310) ||
      (x < 0 && x > -235 && z > 155 && z < 365)
    )
      return false
    for (const [, bounds] of districts)
      if (x >= bounds.x[0] - 20 && x <= bounds.x[1] + 20 && z >= bounds.z[0] - 20 && z <= bounds.z[1] + 20)
        return false
    for (let i = 0; i < line.length; i += 72)
      if (
        line[i + 25] > 0.8 &&
        x > line[i] - 16 &&
        x < line[i + 3] + 16 &&
        z > line[i + 2] - 16 &&
        z < line[i + 11] + 16
      )
        return false
    return true
  }
  function footprint(x: number, z: number, w: number, d: number, h: number) {
    collision.addBox(
      new T.Box3(new T.Vector3(x - w / 2, 0, z - d / 2), new T.Vector3(x + w / 2, h, z + d / 2)),
      'metal',
    )
  }
  const shades = ['#51d9ff', '#ffbb64', '#ff5e99', '#51ede4', '#fe7350', '#adacff']
  for (let x = -460; x < 595; x += 36)
    for (let z = -565; z < 565; z += 36) {
      if (!free(x, z) || rand() < 0.15) continue
      const w = 17 + rand() * 10,
        d = 17 + rand() * 10,
        h = 18 + rand() ** 2 * 110,
        style = Math.floor(rand() * 3)
      tower(x, z, 0, w, d, h, style)
      footprint(x, z, w, d, h)
      const hue = shades[Math.floor(rand() * 6)]
      const col = parseInt(hue.slice(1), 16)
      box(0, 5, 0, w + 0.8, 0.12, d + 0.8, col, 2)
      if (h > 80) box(0, h - 2, 0, w + 0.2, 0.27, d + 0.2, col, 1.3)
      spill(x, z, 24, col, 0.88)
    }
  limits.geometry.dispose()

  // Two pairs of neon service arcades mark the approach to Backend Row.
  function arcade(X: number, Z: number, f: number, num: number, title: string) {
    b.frame(X, Z, f)
    const sin = Math.round(Math.sin(f * half)),
      cos = Math.round(Math.cos(f * half))
    const color = parseInt(shades[num].slice(1), 16)
    const x = X - 10 * sin,
      z = Z - 10 * cos
    box(0, 2, -10, 28, 4, 20, dark)
    footprint(x, z, cos ? 28 : 20, cos ? 20 : 28, 68)
    tower(x, z, 8.65, cos ? 27 : 19, cos ? 19 : 27, 23 + rand() * 44, num % 3)
    b.frame(X, Z, f)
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
    box(0, 8.55, -10, 28, 0.35, 20, metal)
    box(0, 8.47, 0.07, 28, 0.06, 0.15, color, 2)
    for (const x of [-13.75, 13.75]) box(x, 6.4, -0.5, 0.28, 4.3, 0.38, dark)
    box(0, 9.4, 0.31, 26, 1.78, 0.31, metal)

    board(0, 9.4, 0.48, 15, 1.73, title, () => sign(title, 8.65, shades[num]), 1.3)
    for (let side of [-1, 1])
      for (let i = 0; i < 7; i++) box(side * 10.24, 8.8 + i * 0.206, 0.5, 4.84, 0.093, 0.12, dark)
    board(
      0,
      15,
      0.05,
      11,
      8,
      'bill' + num,
      () =>
        num === 0 || num === 1 || num === 5
          ? marquee(num === 0 ? 'postgres' : num === 1 ? 'prometheus' : 'postgis')
          : sign(
              ['PG', '24H', 'VACUUM', 'WAL', 'DBA', 'COMMIT'][num],
              1.38,
              shades[num],
              '#061120',
              'PGSIMCITY  /  NIGHT LINE',
            ),
      [0, 1, 5].includes(num) ? 1.27 : 2.35,
    )
  }
  arcade(-9, -177, 1, 0, 'POSTGRESQL')
  arcade(9, -177, -1, 2, 'MAINTENANCE')
  arcade(-45, -167, 0, 3, 'REPLICATION')
  arcade(45, -167, 0, 1, 'NIGHT EXPRESS')
  arcade(-77, -167, 0, 4, 'WAL ARCHIVE')
  arcade(77, -167, 0, 5, 'QUERY LAB')

  // Front signs use the same PID mapping as the simulation and diagnostic console.
  // Use the same height sequence as createBackends. Keep each active shaft visible
  // through a rain screen of narrow fins, service ladders and projecting sills.
  const height = makeRng(0xb17e5)
  const tubes = scene.getObjectByName('conn.conduit.tubes') as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  if (tubes)
    tubes.material.fragmentShader = tubes.material.fragmentShader.replace(
      'vec4( col, 0.72 )',
      'vec4( col, .117+.22*rim+.14*band )',
    )
  const boards: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = []
  for (let i = 0; i < N_BACKEND_SLOTS; i++) {
    const x = backendX(i),
      z = CITY.backend.z - 5.65
    b.frame(x, z, 2)
    const top = CITY.backend.minH + height() * (CITY.backend.maxH - CITY.backend.minH) - 2.9
    for (const side of [-1, 1]) {
      box(side * 5.1, top / 2 + 1.1, -0.32, 0.29, top - 2.2, 0.66, metal)
      for (const dx of [2.44, 4.64]) box(side * dx, (top + 7) / 2, -0.51, 0.092, top - 7, 0.32, dark)
      box(side * 4.41, 3.79, 0.34, 0.24, 6.44, 0.28, metal)
      box(side * 4.41, 3.89, 0.5, 0.062, 4.87, 0.04, ice, 1.21)
      for (let j = 0; j < 7; j++) box(side * 4.86, 2.92 + j * 0.23, 0.14, 0.62, 0.11, 0.15, metal)
      for (const dx of [5.36, 5.69]) box(side * dx, 4.36, -0.12, 0.097, 4.28, 0.16, dark)
      for (let j = 0; j < 4; j++) box(side * 5.5, 2.66 + j * 1.19, -0.04, 0.66, 0.074, 0.1, metal)
    }
    for (let y = 7.42; y < top; y += 3.16) {
      box(0, y, -0.32, 10.32, 0.21, 0.81, dark)
      box(0, y + 0.081, 0.095, 10.34, 0.041, 0.095, concrete)
      if (y + 1.6 < top)
        for (let j = 0; j < 5; j++) box(4.1, y + 0.38 + j * 0.23, -0.31, 1, 0.13, 0.44, metal)
    }
    // The sign sits under a fluted stainless canopy with a recessed strip.
    box(0, 7.22, 0.17, 9.86, 0.21, 1.29, dark)
    box(0, 7.15, 0.78, 9.86, 0.12, 0.16, metal)
    for (let j = -12; j <= 12; j++) box(j * 0.37, 7.08, 0.37, 0.13, 0.14, 0.84, metal)
    box(0, 6, 0, 9, 2.25, 0.45, dark)
    box(0, 4.84, 0.07, 9, 0.065, 0.48, ice, 1.6)
    const label = poster(
      x,
      6,
      z - 0.25,
      8.7,
      2,
      2,
      'pid' + i,
      () => sign('PID ' + backendPid(i), 4.35, '#8cf3ff'),
      0.95,
    )
    boards.push(label)
    for (const k of [-2, 2]) {
      poster(x + k, 2.66, z - 0.24, 3.92, 4, 2, 'data' + (i % 2), () => bay(i % 2 ? ice : gold), 1.34)
      box(k + 2, 2.66, 0.26, 0.16, 4, 0.17, metal)
    }
    spill(x, z - 3, 10, i % 2 ? ice : gold, 0.92)
  }
  b.frame()
  // Canopy above the access console.
  box(0, 6.85, -144.5, 18.2, 2.9, 0.48, dark)
  for (const side of [-1, 1]) {
    box(side * 8.84, 3.82, -144.5, 0.31, 7.65, 0.48, metal)
    footprint(side * 8.84, -144.5, 0.31, 0.48, 7.65)
    box(side * 8.84, 3.82, -144.78, 0.09, 7.65, 0.055, gold, 2)
  }
  poster(
    0,
    6.85,
    -144.75,
    17.72,
    2.6,
    2,
    'BK',
    () => {
      const plate = surface(2048, 300)
      plate.fillStyle = '#041020'
      plate.fillRect(0, 0, 2048, 300)
      mark(plate, 'postgres', 70, 17, 260, 266)
      plate.fillStyle = '#ffba55'
      plate.font = '800 254px "Barlow Condensed"'
      plate.textAlign = 'center'
      plate.shadowBlur = 8
      plate.shadowColor = '#ffba55'
      plate.fillText('BACKEND ROW', 1170, 232, 1530)
      return texture(plate)
    },
    1.3,
  )
  box(0, deckY - 0.09, deckZ, 19.1, 0.18, 1.65, metal)
  for (const side of [-1, 1]) {
    const x = side * railX
    for (const offset of [-0.41, 0.41]) {
      box(x + offset, 4.76, deckZ - 0.92, 0.074, 9.52, 0.11, metal)
      box(x + offset, 4.76, deckZ - 0.98, 0.05, 9.52, 0.052, gold, 1.9)
      for (let r = 0; r < 9; r++) box(x + offset, r + 0.34, deckZ - 0.57, 0.08, 0.08, 0.69, dark)
    }
    for (let r = 0; r < 24; r++)
      box(
        x,
        0.29 + r * 0.35,
        deckZ - 0.94,
        0.8,
        0.06,
        0.07,
        r % 3 === 0 ? gold : metal,
        r % 3 === 0 ? 1.35 : 0,
      )
    for (const h of [0.48, 1.01]) {
      const w = side === 1 ? 19 : 16.2
      box(0, deckY + h, deckZ + side * 0.76, w, 0.065, 0.06, metal)
      if (h === 1.01) box(0, deckY + h + 0.033, deckZ + side * 0.76, w, 0.017, 0.045, ice, 0.95)
    }
    for (let r = -8; r <= 8; r += 2) box(r, deckY + 0.5, deckZ + side * 0.76, 0.067, 1, 0.067, dark)
    box(x, 9.56, deckZ + 0.62, 0.18, 0.18, 0.2, 0xff3842, 3)
    box(x, 9, deckZ + 0.62, 0.085, 1, 0.085, dark)
    halo(x, 9.56, deckZ + 0.62, 0xff3422, 1.55)
    spill(x, deckZ - 1.3, 4, gold, 0.95)
  }
  for (let r = -53; r <= 53; r++) box(r * 0.17, deckY, deckZ, 0.046, 0.022, 1.55, dark)
  for (const q of cases) {
    spill(q.x, q.z, 10, gold, 0.96)
    halo(q.x, 2.7, q.z, gold, 2.4)
  }
  function lamp(x: number, z: number, f: number, warm: boolean) {
    b.frame(x, z, f)
    footprint(x, z, 0.27, 0.27, 5.5)
    const color = warm ? 0xffb270 : 0xa5e8ff
    const lx = x + Math.sin(f * half) * 1.74,
      lz = z + Math.cos(f * half) * 1.74

    box(0, 2.73, 0, 0.118, 5.46, 0.118, metal)
    box(0, 0.45, 0, 0.28, 0.9, 0.28, dark)
    box(0, 5.46, 0.81, 0.102, 0.09, 1.79, metal)
    box(0, 5.42, 1.74, 0.51, 0.155, 1.01, dark)
    box(0, 5.33, 1.74, 0.41, 0.054, 0.91, color, 2.4)

    halo(lx, 5.24, lz, color, 5.8)
    spill(lx, lz, 11, color, 0.95)
  }
  for (const side of [-1, 1]) {
    for (let x = -114; x <= 114; x += 19) lamp(x + 3, -158 + side * 6, 1 - side, side === 1)
    for (let z = -83; z < 115; z += 18) {
      if (Math.abs(z + 11) < 11 || Math.abs(z - 26) < 11) continue
      lamp(side * 130, z, -side, side < 0)
    }
    for (let x = -110; x < 117; x += 19) lamp(x, 124 + side * 6, 1 - side, side < 0)
  }
  b.frame()
  streetSigns(scene, box, footprint)
  // Overhead rail and utility lines leave the crossings clear at street level.
  for (const z of [railZ]) {
    box(0, 9.56, z, 245, 0.48, 4.58, concrete)
    for (const s of [-1, 1]) {
      box(0, 9.56, z + s * 2.34, 245, 0.87, 0.16, dark)
      box(0, 9.63, z + s * 2.44, 245, 0.066, 0.055, ice, 2.1)
      box(0, 10.38, z + s * 2.1, 245, 0.064, 0.073, metal)
      for (let j = -82; j <= 82; j += 2) box(j, 10.0, z + s * 2.1, 0.055, 0.8, 0.055, metal)
    }
    for (let j = -80; j <= 80; j += 16) {
      if (j === 0) continue
      footprint(j, z, 0.79, 1.48, 9.28)
      box(j, 4.64, z, 0.79, 9.28, 1.48, concrete)
      box(j, 8.86, z, 1.29, 0.74, 4.39, dark)
      box(j, 3.45, z, 0.85, 0.25, 1.51, gold, 1.81)
      box(j - 3, 9.23, z, 0.49, 0.08, 2.3, ice, 3)
      spill(j - 3, z, 5, ice, 0.7)
    }
  }
  const rail = new T.Group()
  rail.position.y = 2.4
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

  rail.position.z = railZ
  // One draw for backlit vapour along the grates. Local coordinates and a
  // camera-facing quad keep the plumes anchored when the player turns.
  b.frame()
  const vents = [
    [-4.6, -165],
    [5.9, -154],
    [-10.7, -149],
    [12, -152],
    [-91, -145],
    [-170, -6],
    [207, -30],
    [-116, 194],
  ]
  const mist = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform float clock;
      varying vec2 surface;
      varying float opacity,phase;
      void main(){
        vec3 base=instanceMatrix[3].xyz;
        float k=float(gl_InstanceID);
        phase=fract(clock*.29+k*.381966);
        float distance=length(cameraPosition-base);
        vec4 view=viewMatrix*vec4(base,1.);
        view.xy+=vec2((.17+phase*.6)*sin(clock*.85+k*4.)+phase*.65,.14+phase*2.9);
        view.xy+=position.xy*(.62+phase*2.7);
        opacity=(1.-phase)*.155*smoothstep(.3,2.,distance)*(1.-smoothstep(25.,67.,distance));
        surface=uv-.5;
        gl_Position=projectionMatrix*view;
      }`,
      fragmentShader: `
      varying vec2 surface;varying float opacity,phase;
      void main(){
        float f=max(0.,1.-dot(surface,surface)*4.);
        float curl=.72+.28*sin(17.*surface.x+phase*12.+2.5*sin(9.*surface.y-phase*9.));
        gl_FragColor=vec4(.48,.78,1.,opacity*curl*f*f);
      }`,
    }),
    vents.length * 8,
  )
  for (const [i, [x, z]] of vents.entries()) {
    for (let j = 0; j < 8; j++) mist.setMatrixAt(i * 8 + j, new T.Matrix4().makeTranslation(x, 0.04, z))
    box(x, 0.04, z, 1.3, 0.058, 0.71, dark)
    for (let j = -6; j <= 6; j++) box(x + j * 0.093, 0.08, z, 0.034, 0.021, 0.646, metal)
    for (const k of [-1, 1]) box(x, 0.084, z + k * 0.35, 1.3, 0.04, 0.035, ice, 1.6)
    spill(x, z, 2.1, ice, 0.7)
  }
  mist.frustumCulled = false
  scene.add(mist)
  // Freight access on Query Lane. Keep the cage in the narrow gap
  // between the I/O deck and the east heap's service gantry.
  b.frame()
  const { x: sx, z: sz, y: sy } = shaft
  function solid(x: number, y: number, z: number, w: number, h: number, d: number) {
    collision.addBox(
      new T.Box3().setFromCenterAndSize(new T.Vector3(x, y, z), new T.Vector3(w, h, d)),
      'metal',
    )
  }
  const cab = new Batch()
  cab.frame(sx, sz)
  cab.box(0, -0.15, 0, 1.97, 0.3, 3.42, metal)
  cab.box(0, 2.8, 0, 2, 0.19, 3.48, dark)
  for (let i = -7; i <= 7; i++) cab.box(0, 0.004, i * 0.21, 1.82, 0.012, 0.035, dark)
  for (const side of [-1, 1]) {
    const x = sx + side * 1.03
    box(x, -23.7, sz, 0.12, 56.6, 0.24, metal)
    box(x, -23.7, sz - 0.14, 0.06, 56.6, 0.033, ice, 1.3)
    for (let i = 0; i <= 13; i++) {
      box(x, bottom + i * 4, sz, 0.18, 0.19, 3.75, dark)
      box(x, bottom + i * 4 + 0.1, sz, 0.18, 0.044, 3.72, i % 3 ? ice : gold, 1.7)
    }
    for (const k of [-1, 1]) cab.box(side * 0.91, 1.35, k * 1.63, 0.1, 2.7, 0.1, metal)
    for (const y of [0.14, 0.52, 1.05, 2.62])
      cab.box(side * 0.92, y, 0, 0.07, 0.065, 3.28, y > 1 ? gold : metal, y > 1 ? 1.4 : 0)
    cab.box(side * 0.78, 2.67, 0, 0.06, 0.08, 3, ice, 2.2)
    cab.box(0, 0.01, side * 1.58, 1.74, 0.025, 0.08, gold, 1.4)
    box(x, sy + 0.51, -96.35, 0.1, 1.08, 15.25, dark)
    box(x, sy + 1.06, -96.35, 0.11, 0.045, 15.25, ice, 0.77)
    box(x, sy + 0.04, -96.35, 0.12, 0.08, 15.25, gold, 1.25)
    box(x, 2.1, -104, 0.14, 4.2, 0.2, metal)
    box(x, 1.73, -104.12, 0.062, 3.4, 0.05, ice, 2.1)
  }
  box(sx, sy - 0.14, -96.35, 2.2, 0.28, 15.28, metal)
  box(sx, 4.59, sz, 2.36, 0.34, 3.84, metal)
  for (let j = 0; j < 6; j++) {
    const h = (sy * (j + 1)) / 6
    box(sx, h / 2, -106.75 + j * 0.5, 2.16, h, 0.5, metal)
    box(sx, h, -106.96 + j * 0.5, 2.12, 0.03, 0.06, gold, 1.55)
  }
  solid(sx, 0.62, -105.36, 2.17, 1.24, 3.25)
  solid(sx, bottom + 1.5, sz, 2.19, 3, 3.57)
  box(sx, 3.58, -104, 4.42, 1.46, 0.21, dark)
  poster(
    sx,
    3.58,
    -104.12,
    4.3,
    1.35,
    2,
    'lift-down',
    () => sign('STORAGE   ↓', 3.2, '#99ffef', '#062c37', 'SERVICE LIFT   /   −52 M     ·     C   BOARD'),
    1.45,
  )
  box(sx, bottom + 3.28, sz + 1.81, 3.69, 1.3, 0.09, dark)
  for (const side of [-1, 1]) box(sx + side * 1.03, bottom + 1.65, sz + 1.79, 0.115, 3.3, 0.115, metal)
  poster(
    sx,
    bottom + 3.28,
    sz + 1.87,
    3.6,
    1.22,
    0,
    'lift-up',
    () => sign('QUERY LANE   ↑', 3, '#ffce80', '#092435', 'SERVICE LIFT     /     C   BOARD'),
    1.5,
  )
  box(89, 2.82, -99.735, 4.78, 1.07, 0.105, dark)
  poster(89, 2.82, -99.8, 4.4, 1, 2, 'stairs', () => sign('STORAGE   /   STAIRS', 4.4, '#a2ffdf'), 1.25)
  for (const x of [86.68, 91.32]) box(x, 1.66, -99.8, 0.12, 3.32, 0.13, metal)
  // Steps up and back down across the 1.1 m plinth on the painted route.
  for (const x of [40.35, 63.65]) {
    box(x, bottom + 0.275, -92, 1.3, 0.55, 2.6, metal)
    solid(x, bottom + 0.275, -92, 1.3, 0.55, 2.6)
    for (const k of [-1, 1]) box(x + 0.58 * k, bottom + 0.56, -92, 0.075, 0.035, 2.6, gold, 1.6)
  }
  for (const z of [-90.87, -93.12]) box(52, bottom + 1.117, z, 22, 0.03, 0.05, ice, 1.25)
  for (const x of [27, 33])
    for (let j = 0; j < 7; j++) {
      const z = -84 + 7 * j
      box(x, bottom + 0.07, z, 0.21, 0.14, 1.72, dark)
      box(x, bottom + 0.15, z, 0.11, 0.035, 1.55, ice, 1.8)
    }
  const cage = cab.finish(scene, detail)
  cage.position.y = sy
  b.finish(scene, detail)
  light.needsUpdate = true
  const shafts = lampMist(scene, lampsInAir, clock)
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
        alpha=.105*(1.-smoothstep(15.,105.,cameraPosition.y))*smoothstep(0.,2.,length(p.xz))*(1.-smoothstep(5.,19.,length(p.xz)));
        gl_Position=projectionMatrix*viewMatrix*vec4(p+cameraPosition,1.);
      }`,
    fragmentShader: 'varying float alpha; void main(){gl_FragColor=vec4(.35,.68,1.,alpha);}',
  })
  const rain = new T.LineSegments(rainGeo, rainMat)
  rain.frustumCulled = false
  scene.add(rain)

  for (const root of scene.children) {
    if (['storage', 'buffer.water', 'roads', 'world.ground', 'world.handles', 'access'].includes(root.name))
      continue
    root.traverse((o) => {
      if (o.layers.isEnabled(0) && !(o instanceof T.Line || o instanceof T.Points))
        o.layers.enable(reflectionLayer)
    })
  }
  const original = boards.map((q) => q.material.color.clone())
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
  // Let the reflected surfaces carry colour, without mirroring the haze itself.
  street.layers.disable(reflectionLayer)
  aprons.traverse((o) => o.layers.disable(reflectionLayer))
  shafts.layers.disable(reflectionLayer)
  mist.layers.disable(reflectionLayer)
  rain.layers.disable(reflectionLayer)
  function night(t: number, level: string, holder: number, elevation: number, submerged: boolean) {
    full = level === 'ultra'
    optics.tick(t, level)
    rainMat.uniforms.time.value = clock.value = t
    rail.position.x = carriageX(t)
    boards.forEach((q, i) =>
      q.material.color.copy(original[i]).multiplyScalar(i === holder ? 2.5 + Math.sin(t * 6) : 1),
    )
    fallback.value = level === 'low'
    mist.visible = !reduceMotion.matches && level !== 'low'
    rain.visible = !submerged && elevation > -5 && elevation < 105 && !reduceMotion.matches
  }
  return { night, occlusion, light, cage, wetAt, detail, splash: optics.splash }
}
