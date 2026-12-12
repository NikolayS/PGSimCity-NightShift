import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeRng } from '../upstream/src/core/util'
import type { CollisionWorld } from '../upstream/src/engine/collision'
import { surface, texture } from './materials'
import { gate, markers, entries, openRegister } from './contest'

const pi = Math.PI
const iron = 0x192033,
  slate = 0x435070,
  pewter = 0x8084a3,
  brass = 0xcc965a,
  gold = 0xffad55,
  frost = 0x88ebff,
  violet = 0xac8aff
const V = T.Vector3

// One shared atlas for the enamel gate and the six slate inscriptions.
function inscriptions() {
  const c = surface(1536, 1024)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const plates: T.BufferGeometry[] = []
  function paint(
    row: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    title: string,
    kicker: string,
    word: string,
    color: string,
  ) {
    const left = row ? ((row - 1) % 2) * 768 : 0
    const top = row ? 256 + Math.floor((row - 1) / 2) * 256 : 0
    const width = row ? 768 : 1536
    c.save()
    c.translate(left + width / 2, top + 128)
    const g = c.createLinearGradient(0, -128, 0, 128)
    g.addColorStop(0, '#3c3d55')
    g.addColorStop(0.45, '#15192d')
    g.addColorStop(1, '#25273b')
    c.fillStyle = g
    c.fillRect(-width / 2, -128, width, 256)
    c.strokeStyle = color
    c.lineWidth = 3
    for (const d of [8, 16]) c.strokeRect(-width / 2 + d, -128 + d, width - d * 2, 256 - d * 2)
    c.fillStyle = color
    c.font = '500 31px "IBM Plex Mono"'
    c.fillText(kicker, 0, -77)
    c.font = '800 ' + (row ? 84 : 129) + 'px "Barlow Condensed"'
    c.shadowColor = color
    c.shadowBlur = 6
    c.fillStyle = '#f5f4ff'
    c.fillText(title, 0, -1, width - 104)
    c.shadowBlur = 0
    c.fillStyle = color
    c.font = '500 32px "IBM Plex Mono"'
    c.fillText(word, 0, 79)
    for (const s of [-1, 1]) {
      c.save()
      c.translate(s * (width / 2 - 38), 0)
      c.rotate(pi / 4)
      c.fillRect(-9, -9, 18, 18)
      c.restore()
    }
    c.restore()
    const plane = new T.PlaneGeometry(w, h).translate(x, y, z)
    const uv = plane.getAttribute('uv')
    for (let i = 0; i < 4; i++)
      uv.setXY(
        i,
        (left + 2 + uv.getX(i) * (width - 4)) / 1536,
        1 - (top + 2 + (1 - uv.getY(i)) * 252) / 1024,
      )
    plates.push(plane)
  }
  paint(
    0,
    0,
    3.88,
    0.246,
    6,
    1,
    'SCARY PATCH CONTEST',
    '✦   P G S I M C I T Y   /   1 9   ✦',
    'P A T C H   G R A V E Y A R D',
    '#ffe3a0',
  )
  markers.forEach((p, i) => {
    const { shape, plate } = entries[i]
    const tag = [
      'FAST PATH',
      'CONCURRENTLY',
      'pg_checksums',
      'UPDATE   /   DELETE',
      'GRAPH_TABLE',
      'import_stats',
    ][i]
    paint(
      i + 1,
      p.x - gate.x,
      1.22,
      p.z - gate.z + 0.417,
      1.98,
      0.66,
      plate,
      'PG 19   /   0' + (i + 1),
      tag,
      shape === 'lamp' ? '#ffcd86' : '#c8bdff',
    )
  })
  return new T.Mesh(
    mergeGeometries(plates),
    new T.MeshBasicMaterial({ map: texture(c), color: new T.Color(0.52, 0.52, 0.55) }),
  )
}

export function graveyard(scene: T.Scene, collision: CollisionWorld, mat: T.Material) {
  const register = openRegister()
  const yard = new T.Group()
  yard.name = 'night.patchGarden'
  yard.position.set(gate.x, 0, gate.z)
  scene.add(yard)
  const rand = makeRng(1919)
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const box = new T.BoxGeometry(),
    point = new T.ConeGeometry(1, 1, 6),
    rod = new T.CylinderGeometry(1, 1, 1, 8)
  const rim = new T.TorusGeometry(1, 0.038, 5, 36)
  const gem = new T.OctahedronGeometry()
  const batches = new Map<T.BufferGeometry, { matrix: T.Matrix4; color: T.Color }[]>()
  const axis = new V(0, 1, 0)
  function add(
    geo: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    power = 0,
    q = new T.Quaternion(),
  ) {
    if (!batches.has(geo)) batches.set(geo, [])
    const paint = new T.Color(color).multiplyScalar(power || 1)
    if (!power) paint.r = -paint.r - 0.001
    batches
      .get(geo)!
      .push({ matrix: new T.Matrix4().compose(new V(x, y, z), q, new V(w, h, d)), color: paint })
  }
  function slab(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    power = 0,
  ) {
    add(box, x, y, z, w, h, d, color, power)
  }
  function line(a: T.Vector3, b: T.Vector3, r: number, color: number, power = 0) {
    const mid = a.clone().lerp(b, 0.5),
      v = b.clone().sub(a)
    add(
      rod,
      mid.x,
      mid.y,
      mid.z,
      r,
      v.length(),
      r,
      color,
      power,
      new T.Quaternion().setFromUnitVectors(axis, v.normalize()),
    )
  }
  function block(x: number, z: number, w: number, h: number, d: number) {
    collision.addBox(
      new T.Box3(
        new V(gate.x + x - w / 2, 0, gate.z + z - d / 2),
        new V(gate.x + x + w / 2, h, gate.z + z + d / 2),
      ),
      'metal',
    )
  }
  const fires: { x: number; y: number; z: number; color: number; size: number }[] = []
  function light(x: number, y: number, z: number, color: number, size: number) {
    fires.push({ x, y, z, color, size })
    add(gem, x, y, z, size * 0.065, size * 0.15, size * 0.065, color, 3)
  }
  function pillar(x: number, z: number, h: number) {
    for (const [y, w, d, c] of [
      [h * 0.5, 0.48, h, slate],
      [0.22, 0.81, 0.44, iron],
      [0.45, 0.65, 0.14, pewter],
      [h - 0.3, 0.57, 0.11, brass],
      [h, 0.78, 0.19, pewter],
      [h + 0.15, 0.61, 0.12, iron],
    ]) {
      slab(x, y, z, w, d, w, c)
    }
    slab(x, h * 0.51, z + 0.246, 0.045, h - 0.91, 0.02, brass)
    add(point, x, h + 0.45, z, 0.3, 0.52, 0.3, brass)
    light(x, h + 0.83, z, gold, 0.99)
    block(x, z, 0.73, h + 0.65, 0.73)
  }
  // A clear avenue through the arch, with a raised kerb along the railings.
  function fence(x: number, z: number, dx: number, dz: number) {
    const w = Math.abs(dx),
      d = Math.abs(dz)
    const cx = x + dx / 2,
      cz = z + dz / 2
    block(cx, cz, w + 0.23, 1.48, d + 0.23)
    for (const y of [0.15, 0.64, 1.18, 1.32]) {
      const t = y === 0.15 ? 0.3 : 0.056
      slab(cx, y, cz, w + t, t, d + t, y === 0.15 ? slate : iron)
    }
    const n = Math.ceil((w + d) / 0.33)
    for (let i = 0; i < n; i++) {
      const a = x + (dx * i) / n,
        b = z + (dz * i) / n
      slab(a, 0.82, b, 0.045, 1.27, 0.045, iron)
      add(point, a, 1.5, b, 0.071, 0.24, 0.071, i % 3 ? pewter : brass)
    }
  }
  for (const s of [-1, 1]) {
    pillar(s * 3.27, 0, 4.35)
    fence(3.27 * s, 0, s * 4.73, 0)
    fence(8 * s, 0, 0, -18)
    for (const z of [0, -9, -18]) pillar(8 * s, z, 1.9)
    for (const v of [0.2, 0.75]) {
      const a = new V(s * 3.25, 2.2 + v, 0),
        b = new V(s * 1.66, 3.42, 0)
      line(a, b, 0.058, brass)
    }
    for (let i = 1; i <= 9; i++) {
      const x = i * 0.314 * s,
        y = 0.82 * (1 - (x / 3.22) ** 2)
      slab(x, 4.4 + y * 0.5, 0, 0.045, y + 0.1, 0.048, iron)
      add(point, x, 4.45 + y, 0, 0.076, 0.23, 0.076, brass)
    }
    for (let k = 0; k < 3; k++) {
      const x = 7.25 * s,
        z = -2.3 - k * 6
      block(x, z, 0.56, 3, 0.58)
      // Bent, bare trees. Successive sections taper toward the twigs.
      function branch(a: T.Vector3, vector: T.Vector3, depth: number) {
        const b = a.clone().add(vector)
        line(a, b, 0.018 * 1.92 ** depth, iron)
        if (!depth) return
        for (const side of [-1, 1]) {
          const v = vector.clone().multiplyScalar(0.69)
          v.x += (side * (0.28 + rand() * 0.44) * depth) / 3
          v.z += (rand() - 0.5) * depth * 0.53
          v.y += rand() * 0.35 - 0.22
          branch(b, v, depth - 1)
        }
      }
      branch(new V(x, 0, z), new V(-s * 0.3, 1.6 + rand() * 0.78, 0), 4)
    }
  }
  fence(-8, -18, 16, 0)
  slab(0, 3.89, 0, 6.23, 1.14, 0.45, iron)
  for (const y of [3.32, 4.46]) slab(0, y, 0, 6.45, 0.065, 0.58, brass)
  add(rim, 0, 5.12, 0.11, 0.65, 0.65, 0.65, brass)
  add(rim, 0, 5.12, 0.11, 0.51, 0.51, 0.51, violet, 1.3)
  light(0, 5.12, 0.21, frost, 1.45)
  for (let j = 0; j < 18; j++) {
    for (let i = -1; i <= 1; i++)
      slab(i * 0.97, 0.039, -j, 0.94, 0.045, 0.963, rand() > 0.5 ? 0x414463 : 0x3d4058)
    for (const s of [-1, 1])
      slab(s * 1.55, 0.055, -j, 0.059, 0.052, 0.965, j % 3 ? brass : violet, j % 3 ? 0 : 1)
  }
  for (const [i, p] of markers.entries()) {
    const x = p.x - gate.x,
      z = p.z - gate.z,
      kind = entries[i].shape
    const bronze = kind === 'lamp',
      accent = bronze ? gold : violet
    block(x, z, 2.55, bronze ? 3.35 : 2.53, 1.26)
    for (const [y, w, h, d, c] of [
      [0.09, 2.68, 0.18, 1.38, iron],
      [0.25, 2.44, 0.17, 1.15, pewter],
      [0.6, 2.14, 0.56, 0.74, slate],
      [0.86, 2.38, 0.1, 0.95, brass],
      [1.23, 2.2, 0.7, 0.81, iron],
      [1.63, 2.31, 0.1, 0.94, pewter],
    ]) {
      slab(x, y, z, w, h, d, c)
    }
    for (const s of [-1, 1]) {
      slab(x + s * 1.03, 1.21, z + 0.406, 0.032, 0.59, 0.025, accent, 1)
      for (let j = 0; j < 4; j++) {
        const a = x + s * (0.64 + rand() * 0.51),
          b = z + 0.46 + rand() * 0.14,
          h = 0.14 + rand() * 0.25
        add(rod, a, 0.18 + h / 2, b, 0.045, h, 0.045, 0xf8d9b5)
        light(a, 0.21 + h, b, gold, 0.32)
      }
    }
    if (bronze) {
      add(rod, x, 1.77, z, 0.61, 0.18, 0.61, iron)
      for (let n = 0; n < 6; n++)
        slab(
          x + 0.43 * Math.sin((n * pi) / 3),
          2.3,
          z + 0.43 * Math.cos((n * pi) / 3),
          0.055,
          1,
          0.055,
          brass,
        )
      add(rod, x, 2.31, z, 0.294, 0.86, 0.294, 0xffcb72, 1.65)
      add(point, x, 3.02, z, 0.7, 0.56, 0.7, brass)
      light(x, 2.33, z + 0.35, gold, 2.7)
    } else {
      // Radial crown of wedge-like stones. One broken crown marks the partial revert.
      for (let j = -8; j <= 8; j++) {
        if (kind === 'split' && j >= 0 && j < 4) continue
        const a = (j * pi) / 17
        add(
          box,
          x + Math.sin(a) * 0.84,
          1.68 + Math.cos(a) * 0.84,
          z,
          0.171,
          0.32,
          0.67,
          pewter,
          0,
          new T.Quaternion().setFromAxisAngle(new V(0, 0, 1), -a),
        )
      }
      add(rim, x, 1.99, 0.035, 0.28, 0.28, 0.28, brass)
      light(x, 1.99, 0.04, accent, 1.34)
    }
    for (let j = 0; j < 28; j++) {
      const side = rand() > 0.5 ? 1 : -1
      const a = x + side * (1.35 + rand() * 0.6),
        b = z + rand() - 0.54
      add(point, a, 0.18, b, 0.085, 0.18 + rand() * 0.67, 0.092, j % 4 ? 0x244752 : 0x6e558c)
    }
  }
  yard.add(inscriptions())
  for (const [geo, instances] of batches) {
    const mesh = new T.InstancedMesh(geo, mat, instances.length)
    instances.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    yard.add(mesh)
  }
  const c = surface(128, 128)
  const fall = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [r, a] of [
    [0, 1],
    [0.12, 0.61],
    [0.29, 0.24],
    [0.6, 0.063],
    [1, 0],
  ])
    fall.addColorStop(r, 'rgba(255,255,255,' + a + ')')
  c.fillStyle = fall
  c.fillRect(0, 0, 128, 128)
  const glow = new T.MeshBasicMaterial({
    map: texture(c),
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })
  const glows = new T.InstancedMesh(new T.PlaneGeometry(), glow, fires.length * 2 + 16)
  const ground = new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), -pi / 2)
  const pose = new T.Object3D()
  const glowColor = new T.Color()
  function glowAt(i: number, x: number, y: number, z: number, size: number, color: number, down = false) {
    pose.position.set(x, y, z)
    pose.scale.setScalar(size)
    if (down) pose.quaternion.copy(ground)
    else pose.rotation.set(0, 0, 0)
    pose.updateMatrix()
    glows.setMatrixAt(i, pose.matrix)
    glows.setColorAt(i, glowColor.setHex(color).multiplyScalar(down ? 0.57 : 0.7))
  }
  fires.forEach(({ x, y, z, color, size }, i) => {
    glowAt(2 * i, x, y, z + 0.09, size * 1.5, color)
    glowAt(2 * i + 1, x, 0.074, z + 0.56, size * 3.2, color, true)
  })
  yard.add(glows)
  // Every solved entry lights a will-o’-the-wisp. Four smaller lights crown
  // the gate for recovered conversations, independently of mission saves.
  const souls = new T.InstancedMesh(
    gem,
    new T.MeshBasicMaterial({ color: new T.Color(frost).multiplyScalar(2.7) }),
    10,
  )
  yard.add(souls)
  // Fixed bounds cover all the possible positions, including the four
  // conversations above the gate. Only the small dynamic meshes move.
  for (const mesh of [souls, glows]) mesh.boundingSphere = new T.Sphere(new V(0, 3, -9), 18)
  let prior = -1
  return {
    register,
    update(t: number, eye: T.Vector3) {
      yard.visible = eye.y > -6 && Math.hypot(eye.x - gate.x, eye.z - gate.z + 9) < 125
      if (!yard.visible) return
      const state = register.marks + register.secrets * 64
      if (prior === state && (still || !state)) return
      if (prior !== state) {
        // A seal on the plinth is visible at reading distance, even with the
        // taller floating light out of view.
        let j = 0
        for (const [i, p] of markers.entries()) {
          if (register.read(i))
            glowAt(2 * fires.length + j++, p.x - gate.x, 0.86, p.z - gate.z + 0.49, 0.66, frost)
        }
        glows.instanceColor!.needsUpdate = true
      }
      prior = state
      const offset = 2 * fires.length + register.total
      let n = 0
      for (let i = 0; i < 10; i++) {
        if (!(state & (1 << i))) continue
        const p = markers[i]
        const x = p ? p.x - gate.x : (i < 8 ? -1 : 1) * (1 + (i % 2) * 0.74)
        const z = p ? p.z - gate.z : 0.4
        const y = (p ? 3.72 : 5.54) + (still ? 0 : Math.sin(t * 1.6 + i) * 0.12)
        glowAt(offset + n, x, y, z + 0.03, 1.7, frost)
        pose.scale.set(0.1, 0.27, 0.1)
        pose.rotation.y = still ? 0 : t * 0.5
        pose.updateMatrix()
        souls.setMatrixAt(n++, pose.matrix)
      }
      souls.count = n
      glows.count = offset + n
      for (const mesh of [souls, glows]) {
        mesh.instanceMatrix.needsUpdate = true
      }
    },
  }
}
