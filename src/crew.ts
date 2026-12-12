import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { sites, spawn } from './shift'
import type { navigation } from './navigation'

export const people = [
  [
    'Mara',
    'Night dispatcher',
    'My daughter rides the first train out. If we miss that departure, I’ll be the one explaining the delay.',
    'See the gold ladders on either side of Backend Row? Climb one and cross to the middle. I left a spare radio relay up there.',
  ],
  [
    'Nia',
    'Vacuum engineer',
    'I used to shovel ballast. Same problem down here. Move it fast enough and the line stays open.',
    'Rook thinks the largest table should always go first. Watch the age of those transactions.',
  ],
  [
    'Rook',
    'Release lead',
    'Dispatch promised a departure by sunrise. I put my name on that promise.',
    'I pushed a change behind a long report once. Every new reader lined up behind me. I can still hear those pagers.',
  ],
  [
    'Ivo',
    'WAL archivist',
    'I keep a second ledger in ink. Laugh if you like. It has brought people home.',
    'A clean startup proves very little. Follow a single ticket all the way from the desk to the gate.',
  ],
  [
    'Uma',
    'Replication lead',
    'When the two clocks agree I can breathe again. Almost.',
    'A blank lag chart once fooled me. I wait for a marker from the last writer, then check the sequence too.',
  ],
  [
    'Len',
    'Backend mechanic',
    'Every red light in that sky is someone waiting for an answer.',
    'If you hear three little clicks, look down. The red mites feed on stalled requests. Fix a console and they scatter.',
  ],
  [
    'Sola',
    'Ticket auditor',
    'I count passengers twice. Once going in, once coming out.',
    'I never sign off on a head count alone. One duplicate can hide a missing passenger.',
  ],
  [
    'Teo',
    'Signal runner',
    'My radio catches fragments of queries. All night long, people asking if there is still a seat.',
    'Press Q to read the overhead traffic. Blue means a request. Green means the result is heading home.',
  ],
]
export const leads = [
  [
    'Use a spare from the same primary. Convert before upgrading. The number on the tool matters too.',
    'Forty five orders arrive every millisecond. The sequence on eighteen needs its own handoff.',
  ],
  [
    'The old content wait split into three modes. The cleanup pin has its own history.',
    'Find where the writers pile up, then measure both latency and extra WAL.',
  ],
  [
    'An unknown number can spoil a whole list. Keep the real ban. Quarantine the mystery entry.',
    'A test with clean values is a start. Can the planner prove the next value will be safe too?',
  ],
  [
    'Check eligibility first. A very high score can belong to a disabled table.',
    'The crew can split index work. The heap scan still has one leader.',
  ],
  [
    'Budget a second copy, its indexes, and every change during the rewrite. Too many updates can ruin it even with space left.',
    'A waiting swap can freeze new readers. Check for stale snapshots, even on reports that have yet to read the table.',
  ],
]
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
    const g = r < 0 ? new T.SphereGeometry(0.5, 16, 10).toNonIndexed() : new RoundedBoxGeometry(w, h, d, 1, r)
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
  const head = pack()
  add(0, 0.068, 0.222, 0.145, 0.013, 0.011, 0x35edff, 0.003, 0, 2)
  for (const k of [-1, 1]) add(k * 0.097, 0.066, 0.201, 0.036, 0.01, 0.014, 0x35edff, 0.002, 0, 2)
  add(0, 0.169, 0.212, 0.081, 0.026, 0.041, 0xffdfa2, 0.007, 0, 2)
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
) {
  const g = parts(),
    sun = new T.MeshBasicMaterial({ vertexColors: true })
  const coats = [0xffa235, 0x46dcde, 0xff6151, 0xb0c5dc, 0xae96fa, 0xb4d768, 0x6cbbea, 0xecad60]
  const fabric = coats.map(
    (color) => new T.MeshStandardMaterial({ vertexColors: true, color, metalness: 0.15, roughness: 0.57 }),
  )
  const metal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.48, roughness: 0.34 })
  const shade = new T.MeshBasicMaterial({
    color: 0x000612,
    transparent: true,
    opacity: 0.61,
    depthWrite: false,
  })
  const disc = new T.CircleGeometry(0.43, 16).rotateX(-Math.PI / 2)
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
  }[] = []
  function create(id: number, x: number, z: number, dx = 0, dz = 0) {
    const body = new T.Group()
    const mesh = (geo: T.BufferGeometry, m: T.Material, x = 0, y = 0) => {
      const o = new T.Mesh(geo, m)
      body.add(o)
      o.position.set(x, y, 0)
      o.layers.enable(2)
      return o
    }
    const jacket = fabric[id % coats.length]
    mesh(g.body, jacket)
    const head = mesh(g.head, metal, 0, 1.621)
    const beacon = new T.Mesh(g.light, sun)
    head.add(beacon)
    const arms = [-1, 1].map((k) => mesh(g.arm, jacket, k * 0.287, 1.411))
    const legs = [-1, 1].map((k) => mesh(g.leg, metal, k * 0.116, 0.932))
    mesh(disc, shade, 0, 0.026).scale.z = 0.72
    const y = floor(x, z)
    body.position.set(x, y, z)
    actors.push({ id, body, head, arms, legs, x, z, dx, dz, y })
    scene.add(body)
  }
  create(0, -2.06, spawn.z + 4.65)
  for (const [i, q] of sites.entries()) {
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
  const bugs = Array.from({ length: 4 }, () => {
    const b = new T.Mesh(g.bug, sun)
    scene.add(b)
    return b
  })
  let talking = -1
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
  function update(t: number, cam: T.Vector3, target: number, preview: boolean) {
    for (const [i, a] of actors.entries()) {
      const patrol = !!(a.dx || a.dz),
        p = a.body.position,
        v = t * 0.28 + i * 1.27
      const wave = Math.sin(v),
        speed = patrol ? Math.cos(v) : 0
      p.x = a.x + a.dx * wave
      p.z = a.z + a.dz * wave
      const dist = p.distanceToSquared(cam)
      a.body.visible = dist < 3600 && dist > 0.235
      if (!a.body.visible) continue
      const step = Math.sin(wave * 15) * speed,
        active = i === talking
      a.body.rotation.y = patrol
        ? Math.atan2(a.dx, a.dz) + Math.PI * 0.5 * (1 - Math.tanh(speed * 9))
        : Math.atan2(cam.x - p.x, cam.z - p.z)
      a.head.rotation.y = Math.sin(t * 1.21 + i) * 0.13
      a.head.rotation.x = Math.sin(t * (active ? 6 : 1.6) + i) * 0.055
      a.head.position.y = 1.625 + Math.sin(t * 2 + i) * 0.007
      for (const k of [0, 1]) {
        a.legs[k].rotation.x = step * (k ? 0.53 : -0.53)
        a.arms[k].rotation.x =
          active && !k
            ? -1.18 + 0.14 * Math.cos(t * 3)
            : step * (k ? -0.42 : 0.42) - 0.085 + 0.055 * Math.sin(2 * t + i + k)
        a.arms[k].rotation.z = (k ? 1 : -1) * 0.12
      }
    }
    const q = sites[target]
    for (const [j, b] of bugs.entries()) {
      b.visible = !preview && !!q && Math.hypot(cam.x - q.x, cam.z - q.z) < 45
      if (!b.visible) continue
      const angle = t * 1.48 + j * 1.57
      b.position.set(
        q.x + Math.sin(angle) * 1.05,
        floor(q.x, q.z) + 1.2 + 0.56 * Math.sin(t * 3 + j),
        q.z + 0.94 * Math.cos(angle),
      )
      b.rotation.set(0.15, angle + Math.PI / 2, 0.35 * Math.sin(t * 4 + j))
    }
  }
  return {
    actors,
    nearest,
    update,
    talk: (id: number) => {
      talking = id
    },
  }
}
