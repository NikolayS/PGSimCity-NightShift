import { surface } from './materials'
import { reflectionLayer } from './streetLight'
import { shouldYield } from './pedestrians'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { sites, spawn } from './shift'
import type { navigation } from './navigation'

// Build the shared articulated parts once. Local +Z faces out of the visor.
function parts() {
  const ink = 0x1a2633,
    carbon = 0x354457,
    silver = 0xc4d6d5,
    copper = 0xf8ab47
  const baked: T.BufferGeometry[] = []
  function add(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    r = 0.02,
    tilt = 0,
    power = 1,
  ) {
    const g =
      r < 0 ? new T.SphereGeometry(0.5, 16, 10).toNonIndexed() : new RoundedBoxGeometry(w, h, d, 1, r)
    if (r < 0) g.scale(w, h, d)
    g.rotateX(tilt)
    g.translate(x, y, z)
    const a = g.getAttribute('position').count,
      arr = new Float32Array(a * 3),
      col = new T.Color(c).multiplyScalar(power)
    for (let j = 0; j < a; j++) col.toArray(arr, j * 3)
    g.setAttribute('color', new T.BufferAttribute(arr, 3))
    baked.push(g)
  }
  function pack() {
    const g = mergeGeometries(baked)!
    baked.length = 0
    return g
  }
  add(0, 1.22, 0, 0.47, 0.58, 0.32, 0xcfd7df, 0.095)
  add(0, 1.03, 0, 0.46, 0.25, 0.33, carbon, 0.065)
  add(0, 1.21, -0.21, 0.35, 0.51, 0.17, ink, 0.05)
  add(0, 1.28, -0.31, 0.26, 0.29, 0.056, silver, 0.03)
  add(0, 1.48, 0, 0.39, 0.18, 0.37, carbon, 0.06)
  add(0, 1.505, 0.02, 0.42, 0.074, 0.39, ink, 0.03)
  add(0, 0.99, 0, 0.49, 0.087, 0.355, ink)
  add(0, 0.99, 0.19, 0.105, 0.074, 0.02, silver)
  for (const k of [-1, 1]) {
    add(k * 0.131, 1.285, 0.159, 0.084, 0.437, 0.038, ink)
    add(k * 0.131, 1.388, 0.185, 0.079, 0.032, 0.01, silver)
    add(k * 0.129, 1.202, 0.205, 0.144, 0.149, 0.06, carbon)
    add(k * 0.129, 1.25, 0.24, 0.14, 0.044, 0.012, ink)
    add(k * 0.214, 0.973, 0.125, 0.098, 0.167, 0.166, carbon)
    add(k * 0.18, 1.34, -0.08, 0.061, 0.35, 0.49, carbon, 0.03)
  }
  add(0.185, 1.585, -0.18, 0.013, 0.35, 0.013, ink)
  add(-0.115, 1.34, 0.202, 0.115, 0.055, 0.04, copper)
  add(0, 1.265, 0.17, 0.014, 0.345, 0.02, ink)
  // Reflective harness, press studs, radio handset and layered belt fasteners.
  for (const k of [-1, 1]) {
    for (const y of [1.322, 1.343]) add(0.131 * k, y, 0.184, 0.077, 0.012, 0.011, silver, 0.003)
    for (const y of [1.155, 1.212]) add(0.166 * k, y, 0.238, 0.011, 0.012, 0.009, silver, 0.003)
    add(0.082 * k, 1.009, 0.181, 0.025, 0.085, 0.027, carbon, 0.004)
    add(0.205 * k, 1.408, 0.13, 0.071, 0.051, 0.055, ink, 0.015)
  }
  for (let j = 0; j < 4; j++) add(-0.13, 1.233 - 0.014 * j, 0.238, 0.101, 0.005, 0.012, ink, 0.002)
  add(0.138, 1.48, 0.171, 0.06, 0.096, 0.038, ink, 0.012)
  add(0.138, 1.485, 0.193, 0.047, 0.052, 0.012, 0x75e4ff, 0.004, 0, 2)
  const body = pack()
  add(0, 0.026, 0, 0.367, 0.39, 0.362, carbon, -1)
  add(0, 0.105, -0.014, 0.39, 0.287, 0.386, 0xd0d9df, -1)
  add(0, 0.06, 0.096, 0.357, 0.214, 0.257, 0x051124, -1)
  add(0, 0.156, 0.116, 0.38, 0.046, 0.233, ink, 0.022)
  add(0, -0.069, 0.148, 0.226, 0.107, 0.092, carbon, 0.045)
  for (const k of [-1, 1]) {
    add(k * 0.188, 0.023, 0, 0.052, 0.149, 0.132, ink, 0.025)
    add(k * 0.209, 0.023, 0, 0.021, 0.09, 0.085, copper)
    for (let i = 0; i < 3; i++) add(k * (0.045 + 0.021 * i), -0.073, 0.194, 0.009, 0.05, 0.008, ink)
  }
  for (const k of [-1, 1]) {
    add(k * 0.222, 0.023, 0, 0.019, 0.056, 0.063, carbon, 0.009)
    add(k * 0.123, -0.047, 0.145, 0.057, 0.051, 0.031, ink, 0.009)
    add(k * 0.09, 0.19, 0.023, 0.014, 0.009, 0.148, ink, 0.005, 0.18)
    for (let j = 0; j < 4; j++) add(k * (0.135 + j * 0.009), 0.128, 0.16, 0.005, 0.017, 0.01, carbon, 0.002)
  }
  add(0, 0.192, 0.081, 0.122, 0.042, 0.075, carbon, 0.008)
  add(0, -0.031, 0.189, 0.126, 0.008, 0.01, 0x5694bb, 0.003)
  const head = pack()
  add(0, 0.068, 0.222, 0.145, 0.013, 0.011, 0x35edff, 0.003, 0, 2)
  for (const k of [-1, 1]) add(k * 0.097, 0.066, 0.201, 0.036, 0.01, 0.014, 0x35edff, 0.002, 0, 2)
  add(0, 0.169, 0.212, 0.081, 0.026, 0.041, 0xffdfa2, 0.007, 0, 2)
  for (let i = -3; i <= 3; i++) add(i * 0.012, 0.17, 0.235, 0.006, 0.015, 0.005, 0xffefc6, 0.001, 0, 2)
  const light = pack()
  add(0, -0.212, 0.018, 0.19, 0.481, 0.219, carbon, 0.062, -0.09)
  add(0, -0.433, 0.054, 0.166, 0.158, 0.207, ink, 0.045)
  add(0, -0.618, 0, 0.155, 0.368, 0.167, carbon, 0.052, 0.16)
  add(0, -0.645, 0.01, 0.164, 0.054, 0.176, silver)
  add(0, -0.77, -0.018, 0.177, 0.195, 0.19, ink, 0.036)
  add(0, -0.858, 0.034, 0.183, 0.132, 0.304, ink, 0.04)
  add(0, -0.919, 0.036, 0.186, 0.038, 0.309, 0x0c1721, 0.012)
  const leg = pack()
  add(0, -0.125, -0.009, 0.15, 0.35, 0.182, 0xc2cad5, 0.063, 0.07)
  add(0, -0.13, -0.01, 0.16, 0.053, 0.19, silver)
  add(0, -0.294, -0.012, 0.15, 0.145, 0.169, ink, 0.056)
  add(0, -0.443, 0.045, 0.141, 0.287, 0.153, carbon, 0.045, -0.39)
  add(0, -0.521, 0.076, 0.15, 0.044, 0.165, copper, 0.018, -0.4)
  add(0, -0.63, 0.122, 0.132, 0.18, 0.143, ink, 0.048, -0.38)
  for (const k of [-1, 1]) {
    add(0.077 * k, -0.128, 0.003, 0.007, 0.091, 0.098, ink, 0.003)
    add(0.081 * k, -0.12, 0.003, 0.004, 0.014, 0.075, silver, 0.002)
  }
  for (let j = -1; j <= 1; j++) add(0.033 * j, -0.687, 0.147, 0.029, 0.094, 0.083, ink, 0.013, -0.38)
  const arm = pack()
  add(0, 0, 0, 0.36, 0.2, 0.46, ink, -1)
  for (const k of [-1, 1]) {
    add(k * 0.081, 0.057, 0.143, 0.104, 0.073, 0.132, 0xff1f11, -1, 0, 3)
    for (let i = -1; i <= 1; i++)
      add(k * 0.179, -0.055, i * 0.12, 0.059, 0.228, 0.064, copper, 0.018, i * 0.6)
  }
  return { body, head, light, leg, arm, bug: pack() }
}
export function crew(
  scene: T.Scene,
  nav: ReturnType<typeof navigation>,
  floor: (x: number, z: number) => number,
  grid: T.Texture,
) {
  const g = parts(),
    sun = new T.MeshBasicMaterial({ vertexColors: true })
  const coats = [0xffa235, 0x46dcde, 0xff6151, 0xb0c5dc, 0xae96fa, 0xb4d768, 0x6cbbea, 0x368cff]
  const fabric = coats.map(
    (color) => new T.MeshStandardMaterial({ vertexColors: true, color, metalness: 0.15, roughness: 0.57 }),
  )
  const metal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.48, roughness: 0.34 })
  // Sample the same street light field as the wet ground. One shader program is
  // shared by the coats, visors and helmets. The rim follows their joint normals.
  for (const suit of [...fabric, metal]) {
    suit.userData.pgTheme = true
    suit.onBeforeCompile = (shader) => {
      shader.uniforms.streetGlow = { value: grid }
      shader.vertexShader =
        'varying vec3 streetPos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          streetPos = (modelMatrix * vec4(position, 1.)).xyz;
        `,
        )
      shader.fragmentShader =
        'uniform sampler2D streetGlow;varying vec3 streetPos;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          float edge = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
          vec3 bounce=texture2D(streetGlow,streetPos.xz/1200.+.5).rgb;
          float fromSky = .44+.56*normal.y;
          vec3 rim=mix(vec3(.09,.41,.59), vec3(.97,.53,.23), smoothstep(-.5,.7,normal.x));
          outgoingLight += max(.12,fromSky) * diffuseColor.rgb * (bounce*.63+vec3(.32,.39,.50));
          outgoingLight += edge*(rim*.46+bounce*.28)*max(.27,fromSky);
          #include <opaque_fragment>
        `,
        )
    }
  }
  const feet = surface(96, 96)
  const shadow = feet.createRadialGradient(48, 48, 0, 48, 48, 48)
  shadow.addColorStop(0, '#ffffffff')
  shadow.addColorStop(0.37, '#ffffffc3')
  shadow.addColorStop(1, '#ffffff00')
  feet.fillStyle = shadow
  feet.fillRect(0, 0, 96, 96)
  const shade = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(feet.canvas),
    color: 0x000612,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  })
  const disc = new T.PlaneGeometry(1.55, 2.05).rotateX(-Math.PI / 2)
  const actors: {
    id: number
    body: T.Group
    head: T.Mesh
    arms: T.Mesh[]
    legs: T.Mesh[]
    x: number
    z: number
    dx: number
    dz: number
    y: number
    phase: number
  }[] = []
  function create(id: number, x: number, z: number, dx = 0, dz = 0, y = floor(x, z)) {
    const body = new T.Group()
    const mesh = (geo: T.BufferGeometry, m: T.Material, x = 0, y = 0) => {
      const o = new T.Mesh(geo, m)
      body.add(o)
      o.position.set(x, y, 0)
      o.layers.enable(reflectionLayer)
      return o
    }
    const jacket = fabric[id % coats.length]
    mesh(g.body, jacket)
    const head = mesh(g.head, metal, 0, 1.621)
    const beacon = new T.Mesh(g.light, sun)
    head.add(beacon)
    const arms = [-1, 1].map((k) => mesh(g.arm, jacket, k * 0.287, 1.411))
    const legs = [-1, 1].map((k) => mesh(g.leg, metal, k * 0.116, 0.932))
    const shadow = mesh(disc, shade, 0, 0.048)
    shadow.position.z = -0.23
    shadow.layers.disable(reflectionLayer)
    body.position.set(x, y, z)
    actors.push({ id, body, head, arms, legs, x, z, dx, dz, y, phase: actors.length * 1.27 })
    scene.add(body)
  }
  create(0, -2.06, spawn.z + 4.65)
  for (const [i, q] of sites.entries()) {
    if (q.y !== undefined) {
      create(1, q.x + 2, q.z, 0, 0, q.y)
      continue
    }
    const x = Math.round(q.x),
      z = Math.round(q.z)
    const at = [
      [2, 0],
      [-2, 0],
      [2, 1],
      [-2, -1],
      [0, -2],
      [0, 2],
    ].find(([a, b]) => nav.walkable(x + a, z + b))
    if (at) create(i || 7, x + at[0], z + at[1])
    for (const side of [-1, 1]) {
      for (let offset = 6; offset <= 16; offset += 2) {
        const a = x + side * offset,
          b = z + side * 5
        if (
          !Array.from(
            { length: 11 },
            (_, j) => nav.walkable(a, b + j - 5) && Math.abs(floor(a, b + j - 5) - floor(a, b)) < 0.14,
          ).every(Boolean)
        )
          continue
        create(7, a, b, 0, 5)
        break
      }
    }
  }
  for (const x of [-6, 7])
    if (Array.from({ length: 11 }, (_, i) => nav.walkable(x, -169 + i)).every(Boolean))
      create(7, x, -164, 0, 5)
  for (const a of actors) nav.reserveLane(a.x, a.z, a.dx, a.dz, a.y)
  const bugs = Array.from({ length: 4 }, () => {
    const b = new T.Mesh(g.bug, sun)
    scene.add(b)
    return b
  })
  let talking = -1,
    speech = 0
  const from = new T.Vector3(),
    to = new T.Vector3()
  function nearest(p: { x: number; z: number; floor: number }) {
    let best = -1,
      d = 5.65
    from.set(p.x, p.floor + 1.65, p.z)
    for (const [i, a] of actors.entries()) {
      if (a.dx || a.dz) continue
      const m = Math.hypot(p.x - a.x, p.z - a.z)
      if (
        m < d &&
        m > 0.49 &&
        Math.abs(a.y - p.floor) < 1.5 &&
        !nav.obstructed(from, to.set(a.x, a.y + 1.62, a.z))
      ) {
        best = i
        d = m
      }
    }
    return best
  }
  let previous = 0
  const steps: T.Vector3[] = []
  function update(
    t: number,
    cam: T.Vector3,
    target: number,
    preview: boolean,
    inspecting = false,
    resolved = false,
  ) {
    steps.length = 0
    const dt = Math.max(0, Math.min(0.12, t - previous))
    previous = t
    for (const [i, a] of actors.entries()) {
      const patrol = !!(a.dx || a.dz),
        p = a.body.position
      const old = a.phase,
        v = a.phase + dt * 0.28,
        wave = Math.sin(v)
      const x = a.x + a.dx * wave,
        z = a.z + a.dz * wave
      const waiting = patrol && !preview && shouldYield(cam, p, x, z)
      if (!waiting) {
        a.phase = v
        p.x = x
        p.z = z
      }
      const speed = patrol && !waiting ? Math.cos(v) : 0
      const dist = p.distanceToSquared(cam)
      a.body.visible = dist < 3600 && dist > 0.235
      if (!a.body.visible) continue
      const step = Math.sin(wave * 15) * speed,
        active = i === talking
      // Each boot lands at a reversal of the animated leg swing.
      if (
        !preview &&
        dist < 121 &&
        Math.abs(speed) > 0.3 &&
        Math.cos(15 * Math.sin(old)) * Math.cos(15 * wave) < 0
      )
        steps.push(p)
      a.body.rotation.y = patrol
        ? Math.atan2(a.dx, a.dz) + Math.PI * 0.5 * (1 - Math.tanh(Math.cos(a.phase) * 9))
        : Math.atan2(cam.x - p.x, cam.z - p.z)
      a.head.rotation.y = Math.sin(t * 1.21 + i) * 0.13
      a.head.rotation.x = Math.sin(t * 1.6 + i) * 0.045 + (active ? speech * 0.072 : 0)
      a.head.position.y = 1.625 + Math.sin(t * 2 + i) * 0.007
      for (const k of [0, 1]) {
        a.legs[k].rotation.x = step * (k ? 0.53 : -0.53)
        a.arms[k].rotation.x =
          active && !k
            ? -0.51 - 0.36 * speech + 0.1 * Math.cos(t * 3)
            : step * (k ? -0.42 : 0.42) - 0.085 + 0.055 * Math.sin(2 * t + i + k)
        a.arms[k].rotation.z = (k ? 1 : -1) * 0.12
      }
    }
    const q = sites[target]
    const baseY = q && Math.hypot(cam.x - q.x, cam.z - q.z) < 45 ? (q.y ?? floor(q.x, q.z)) : 0
    for (const [j, b] of bugs.entries()) {
      b.visible = !preview && !resolved && !!q && Math.hypot(cam.x - q.x, cam.z - q.z) < 45
      if (!b.visible) continue
      const angle = t * 1.48 + j * 1.57
      b.position.set(
        q.x + Math.sin(angle) * 1.05,
        // Circle the base while a player reads the display. Disperse on success.
        baseY + (inspecting ? 0.4 + 0.16 * Math.sin(t * 3 + j) : 1.2 + 0.56 * Math.sin(t * 3 + j)),
        q.z + 0.94 * Math.cos(angle),
      )
      b.rotation.set(0.15, angle + Math.PI / 2, 0.35 * Math.sin(t * 4 + j))
    }
  }
  return {
    actors,
    positions: actors.map((a) => a.body.position),
    steps,
    nearest,
    update,
    speaking: (level: number) => {
      speech = level
    },
    talk: (id: number) => {
      talking = id
    },
  }
}
