import { inBasin, inPool, swimExit, gates } from './pool'
import { bottom, hallEnd, inStair, lowerDock, stairPath, streetEnd, topDock } from './descent'
import { streetAt, streets, streetLabels } from './streets'
import { Box3, Ray, Vector3 } from 'three'
import type { CollisionWorld } from '../upstream/src/engine/collision'
import { createMoveResult } from '../upstream/src/engine/collision'
import { CITY, TABLES, tableX, BUFFER_POOL_GATES, DISTRICT_BOUNDS } from '../upstream/src/world/layout'
import { sampleOutline, outlineBounds } from '../upstream/src/world/slonik'
import { sites, siteCase, storageSite, type Point } from './shift'
import { stops, gate } from './contest'
export const gardenStart = sites.length
const cases = [...sites, ...stops]
import { playerRadius as radius, separation, slidePast } from './pedestrians'

export type Walker = Point & { floor: number; height: number; velocity: number }
const from = new Vector3(),
  to = new Vector3(),
  probe = new Vector3(),
  result = createMoveResult()
export function move(
  collision: CollisionWorld,
  p: Walker,
  x: number,
  z: number,
  dt: number,
  people: readonly Vector3[],
  poolStep: (x: number, z: number, dt: number) => void,
) {
  from.set(p.x, p.floor + p.height, p.z)
  to.set(x, from.y, z)
  collision.move(from, to, radius, 1.8, result)
  const q = result.position
  // Clip the world-constrained move to the crew. A shoulder can redirect
  // the step towards a wall, so check the resulting path against the city.
  for (let pass = 0; pass < 3; pass++) {
    to.copy(q)
    let touched = false
    for (const person of people) {
      if (slidePast(from, to, person)) touched = true
    }
    if (!touched) break
    collision.move(from, to, radius, 1.8, result)
    if (q.x === to.x && q.z === to.z) break
    if (pass === 2) q.copy(from)
  }
  // Shared memory floats above storage. Only a player on this level may
  // use the basin's volume instead of requiring a walkable mesh below.
  if (p.floor >= CITY.buf.baseY - 0.1 && inPool(q.x, q.z)) return poolStep(q.x, q.z, dt)
  const ground = collision.groundAt(probe.set(q.x, p.floor + 0.83, q.z), 1.64)
  // Do not let a spectator jump off the island or cross the excavation in midair.
  if (ground !== null && ground >= CITY.storage.y - 1) {
    p.x = q.x
    p.z = q.z
    p.floor = ground
  }
  p.velocity -= dt * 22
  if (
    p.velocity > 0 &&
    collision.ceilingAt(probe.set(p.x, p.floor + p.height + 1.8, p.z), radius, p.velocity * dt + 0.02) !==
      null
  )
    p.velocity = 0
  p.height = Math.max(0, p.height + p.velocity * dt)
  if (!p.height) p.velocity = 0
}

const ring = sampleOutline(24)
const bounds = outlineBounds(ring)
const offsetX = 4 - Math.floor(bounds.x0),
  offsetZ = 4 - Math.floor(bounds.z0)
const w = Math.ceil(bounds.x1) + offsetX + 5,
  h = Math.ceil(bounds.z1) + offsetZ + 5
const index = (x: number, z: number) => Math.round(x) + offsetX + w * (Math.round(z) + offsetZ)
const xOf = (i: number) => (i % w) - offsetX,
  zOf = (i: number) => Math.floor(i / w) - offsetZ
const dirs = [-1, 1, -w, w]
const hallDirs = [-w, w, -1, 1]
const pit = CITY.pit,
  deck = CITY.deck
const contour = new Path2D()
for (let i = 0; i < ring.length; i += 2) contour.lineTo(ring[i], ring[i + 1])
contour.closePath()

// The route planner uses a one-metre raster of the island and static collision geometry.
// Player movement always uses the original 3D surfaces, rails, stairs and moving solids.
export function navigation(collision: CollisionWorld) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.translate(offsetX + 0.5, offsetZ + 0.5)
  ctx.fillStyle = '#264353'
  ctx.fill(contour)
  ctx.strokeStyle = '#67b2cc'
  ctx.lineWidth = 2
  ctx.stroke(contour)
  ctx.clearRect(-pit.x, -pit.z, 2 * pit.x, 2 * pit.z)
  ctx.fillStyle = '#466476'
  for (const gate of BUFFER_POOL_GATES) {
    const sign = gate.side === 'west' || gate.side === 'north' ? -1 : 1
    if (gate.side === 'north' || gate.side === 'south')
      ctx.fillRect(gate.at - 2.8, 0, 5.6, sign * (pit.z + 2))
    else ctx.fillRect(0, gate.at - 2.8, sign * (pit.x + 2), 5.6)
  }
  ctx.fillRect(-deck.w / 2, -deck.d / 2, deck.w, deck.d)
  ctx.strokeStyle = '#86d9f96b'
  ctx.lineWidth = 2
  for (const name of ['clients', 'wal', 'maintenance', 'replication', 'backends']) {
    const b = DISTRICT_BOUNDS[name]
    ctx.strokeRect(b.x[0], b.z[0], b.x[1] - b.x[0], b.z[1] - b.z[0])
  }
  const raster = ctx.getImageData(0, 0, w, h)
  const pass = new Uint8Array(w * h)
  for (let i = 0; i < pass.length; i++) pass[i] = Number(raster.data[i * 4 + 3] > 230)
  // The access ramps lead into the buffer pool. Keep the guide on dry pavement.
  const curb = Math.ceil(CITY.buf.halfSpan + 1.2)
  for (let z = -curb; z <= curb; z++)
    for (let x = -curb; x <= curb; x++) {
      pass[index(x, z)] = 0
      raster.data.set([22, 113, 140, 255], 4 * index(x, z))
    }
  // A second floor plan, cut from the same solids at foot height. Keep the
  // switchback and plinth on their own surveyed path above this raster.
  const hall = document.createElement('canvas')
  hall.width = w
  hall.height = h
  const below = hall.getContext('2d')!
  const plan = below.createImageData(w, h)
  const open = new Uint8Array(w * h)
  for (let z = -94; z <= 99; z++)
    for (let x = -111; x <= 111; x++) {
      const i = index(x, z)
      open[i] = Number(!(x >= 65 && x <= 91 && z <= -86))
      plan.data.set(open[i] ? [28, 84, 87, 255] : [56, 108, 111, 255], 4 * i)
    }
  const mesh = collision.debugMesh()
  const blockers: Box3[] = []
  const boxes = mesh.geometry.getAttribute('position').array
  // The collider's debug view represents each box with two four-edge rings and four uprights.
  for (let k = 0; k < boxes.length; k += 72) {
    const x0 = boxes[k],
      z0 = boxes[k + 2],
      x1 = boxes[k + 3],
      z1 = boxes[k + 11]
    const minY = boxes[k + 1],
      maxY = boxes[k + 25]
    if (maxY > 1.7) blockers.push(new Box3(new Vector3(x0, minY, z0), new Vector3(x1, maxY, z1)))
    if (minY < bottom + 1.9 && maxY > bottom + 0.82) {
      if (maxY <= 1.7) blockers.push(new Box3(new Vector3(x0, minY, z0), new Vector3(x1, maxY, z1)))
      for (let z = Math.ceil(z0 - 0.65); z <= z1 + 0.65; z++)
        for (let x = Math.ceil(x0 - 0.65); x <= x1 + 0.65; x++) {
          const i = index(x, z)
          if (!open[i]) continue
          open[i] = 0
          plan.data.set([10, 30, 43, 255], 4 * i)
        }
    }
    if (minY > 5 || maxY < 0.7) continue
    for (let z = Math.ceil(z0 - 0.84); z <= z1 + 0.84; z++)
      for (let x = Math.ceil(x0 - 0.84); x <= x1 + 0.84; x++) {
        const i = index(x, z)
        if (!pass[i]) continue
        const level = Math.abs(x) < pit.x && Math.abs(z) < pit.z ? 3 : 0
        if (maxY <= level + 0.82 || minY >= level + (level ? 1.8 : 2.4)) continue
        pass[i] = 0
        raster.data.set([11, 28, 44, 255], i * 4)
      }
  }
  mesh.geometry.dispose()
  // Add the street markings to the map without painting over a building,
  // cutting across a pit or changing a single cell in the route planner.
  for (const s of streets) {
    for (let u = s.from; u <= s.to; u++)
      for (let v = -4; v <= 4; v++) {
        const i = s.axis === 'x' ? index(u, s.at + v) : index(s.at + v, u)
        if (pass[i]) raster.data.set(v === 0 ? [132, 201, 213, 255] : [57, 110, 130, 255], i * 4)
      }
  }
  ctx.putImageData(raster, 0, 0)
  below.putImageData(plan, 0, 0)
  const next = new Int32Array(w * h),
    queue = new Int32Array(w * h)
  let destination = -1
  // The guide can avoid the few short patrol lanes once at map generation
  // instead of rebuilding the island distance field on every animated step.
  // This has no effect on manual movement through an empty lane.
  function reserveLane(x: number, z: number, dx: number, dz: number, y = 0) {
    const grid = y < -5 ? open : pass
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dz) * 4))
    for (let i = 0; i <= count; i++) {
      const t = (i * 2) / count - 1
      const a = x + dx * t,
        b = z + dz * t
      for (let ix = Math.floor(a); ix <= Math.ceil(a); ix++)
        for (let iz = Math.floor(b); iz <= Math.ceil(b); iz++)
          if (Math.hypot(ix - a, iz - b) < separation + 0.1) grid[index(ix, iz)] = 0
    }
    destination = -1
  }
  const ports = [streetEnd, hallEnd, topDock, lowerDock]
  const street = cases.length,
    landing = street + 1,
    liftTop = street + 2,
    liftBase = street + 3
  function field(goal: number) {
    next.fill(-1)
    destination = goal
    const t =
      goal === storageSite
        ? { ...cases[goal], z: cases[goal].z - 2 }
        : (cases[goal] ?? ports[goal - street])
    const grid = t.y === bottom ? open : pass
    const reach = goal === storageSite || goal >= gardenStart ? 0 : 2.5
    const order = goal === storageSite ? hallDirs : dirs
    let n = 0
    for (let z = t.z - 2; z <= t.z + 2; z++)
      for (let x = t.x - 2; x <= t.x + 2; x++) {
        const i = index(x, z)
        if (grid[i] && Math.hypot(x - t.x, z - t.z) <= reach) {
          queue[n++] = i
          next[i] = i
        }
      }
    for (let k = 0; k < n; k++) {
      const i = queue[k]
      for (let d = 0; d < 4; d++) {
        const j = i + order[d]
        if (grid[j] && next[j] === -1) {
          next[j] = i
          queue[n++] = j
        }
      }
    }
    return n
  }
  function planar(p: Point, goal: number, limit: number, underground = false) {
    if (destination !== goal) field(goal)
    let cur = index(p.x, p.z)
    if (next[cur] < 0) {
      let best = Infinity
      for (let j = -6; j <= 6; j++)
        for (let i = -6; i <= 6; i++) {
          const n = index(p.x + i, p.z + j)
          if (next[n] >= 0 && i * i + j * j < best) {
            cur = n
            best = i * i + j * j
          }
        }
    }
    const path: Point[] = []
    while (next[cur] >= 0 && path.length < limit) {
      path.push({ x: xOf(cur), z: zOf(cur), y: underground ? bottom : undefined })
      if (cur === next[cur]) break
      cur = next[cur]
    }
    return path
  }
  function route(
    p: Point & { floor: number },
    goal: number,
    limit = 4000,
    viaLift = goal !== storageSite,
  ): Point[] {
    if (inBasin(p)) {
      const { path, exit } = swimExit(p, limit)
      if (path.length < limit)
        path.push(...route({ ...exit, floor: deck.top }, goal, limit - path.length + 1, viaLift).slice(1))
      return path
    }
    const down = goal === storageSite
    if (inStair(p)) {
      const path: Point[] = stairPath(p, down, limit)
      if (path.length < limit)
        path.push(...planar(down ? hallEnd : streetEnd, goal, limit - path.length + 1, down).slice(1))
      return path
    }
    const underground = p.floor < -5
    if (underground === down) return planar(p, goal, limit, underground)
    if (viaLift) return planar(p, down ? liftTop : liftBase, limit, underground)
    const path = planar(p, down ? street : landing, limit, underground)
    const join = down ? streetEnd : hallEnd
    if (path.length < limit) {
      path.push(...stairPath({ ...join, floor: join.y }, down, limit - path.length + 1).slice(1))
    }
    return path
  }
  function draw(
    m: CanvasRenderingContext2D,
    p: Point & { yaw: number; floor: number },
    goal: number,
    path: Point[],
    wide: boolean,
    recovery = false,
  ) {
    const under = p.floor < -5
    const scale = under ? (wide ? 1.27 : 1.9) : wide ? Math.min(304 / w, 304 / h) : 1.05
    const ratio = wide ? 3 : 1
    if (m.canvas.width !== 372 * ratio) m.canvas.width = m.canvas.height = 372 * ratio
    m.setTransform(ratio, 0, 0, ratio, 0, 0)
    m.clearRect(0, 0, 372, 372)
    m.translate(186, 186)
    m.scale(scale, scale)
    m.translate(wide ? (under ? 0 : offsetX - w / 2) : -p.x, wide ? (under ? -2 : offsetZ - h / 2) : -p.z)
    m.drawImage(under ? hall : c, -offsetX, -offsetZ)
    if (!under) drawPool(m, scale, wide, p)
    m.strokeStyle = '#ffc14b'
    m.lineWidth = 3.7 / scale
    m.beginPath()
    m.moveTo(p.x, p.z)
    for (const point of path) {
      if (under && point.y === undefined) break
      if (!under && point.y !== undefined && point.y < -5) break
      m.lineTo(point.x, point.z)
    }
    const end = path.at(-1)
    if (
      under === (goal === storageSite) &&
      end &&
      Math.hypot(end.x - cases[goal].x, end.z - cases[goal].z) < 3
    )
      m.lineTo(cases[goal].x, cases[goal].z)
    m.stroke()
    for (let j = 0; j < cases.length; j++) {
      if ((j === storageSite) !== under || (j >= 5 && j !== goal && !under)) continue
      m.fillStyle =
        j === goal
          ? '#ffc14b'
          : !recovery && goal < gardenStart && j < siteCase[goal]
            ? '#74edc3'
            : '#cbd9eb'
      m.beginPath()
      m.arc(cases[j].x, cases[j].z, (j === goal ? 7 : 4) / scale, 0, Math.PI * 2)
      m.fill()
    }
    if (wide && under) {
      m.save()
      m.font = '800 10px "Barlow Condensed",sans-serif'
      m.textAlign = 'center'
      m.fillStyle = '#b1ebe1'
      TABLES.forEach((table, i) => {
        m.save()
        m.translate(tableX(i), -54)
        m.rotate(-Math.PI / 2)
        m.fillText(table.name, 0, 3, 58)
        m.restore()
      })
      m.fillText('INDEX ROW', 0, 28)
      m.fillText('pg_toast', 26, 84)
      m.restore()
    }
    if (wide && !under) streetLabels(m, streetAt(p.x, p.z))
    if (!under && (wide || goal < gardenStart)) {
      m.save()
      m.translate(gate.x, gate.z - 7)
      m.scale(1 / scale, 1 / scale)
      m.fillStyle = '#cba4ff'
      m.strokeStyle = '#201631'
      m.lineWidth = 1.6
      m.beginPath()
      m.arc(0, -2, 5, Math.PI, 0)
      m.lineTo(5, 5)
      m.lineTo(-5, 5)
      m.closePath()
      m.fill()
      m.stroke()
      m.fillStyle = '#201631'
      m.fillRect(-1, -4, 2, 6)
      m.fillRect(-3, -2, 6, 1.6)
      if (wide) {
        // Keep a slot between the Arrivals Ave and Query Lane labels.
        m.strokeStyle = '#cba4ff'
        m.lineWidth = 1
        m.beginPath()
        m.moveTo(4, -3)
        m.lineTo(44, -31)
        m.lineTo(58, -31)
        m.stroke()
        m.fillStyle = '#201631'
        m.beginPath()
        m.roundRect(58, -40, 83, 18, 3)
        m.fill()
        m.stroke()
        m.fillStyle = '#e1c8ff'
        m.textAlign = 'center'
        m.font = '800 12px "Barlow Condensed",sans-serif'
        m.fillText('Graveyard', 99, -27)
      }
      m.restore()
    }
    for (const [dock, name] of [
      [under ? lowerDock : topDock, 'Lift'],
      [under ? { x: 67, z: -92 } : streetEnd, 'Stairs'],
    ] as const) {
      m.fillStyle = '#98f4e1'
      m.fillRect(dock.x - 2 / scale, dock.z - 2 / scale, 4 / scale, 4 / scale)
      if (wide) {
        m.save()
        m.translate(dock.x, dock.z)
        m.scale(1 / scale, 1 / scale)
        if (!under) {
          // The two entrances are only about 13 pixels apart at city scale.
          const side = name === 'Lift' ? -1 : 1
          m.beginPath()
          m.moveTo(0, 0)
          m.lineTo(21 * side, 4)
          m.lineWidth = 1
          m.strokeStyle = '#98f4e1'
          m.stroke()
          m.translate(21 * side, -2)
        }
        m.fillStyle = '#052935'
        m.fillRect(-15, 5, 30, 13)
        m.fillStyle = '#b7fff1'
        m.textAlign = 'center'
        m.font = '800 11px "Barlow Condensed",sans-serif'
        m.fillText(name, 0, 15)
        m.restore()
      }
    }
    m.translate(p.x, p.z)
    m.rotate(-p.yaw)
    const iconScale = (wide ? 0.68 : 1) / scale
    m.scale(iconScale, iconScale)
    m.fillStyle = '#fff'
    m.strokeStyle = '#02172a'
    m.lineWidth = 2
    m.beginPath()
    m.moveTo(0, -14)
    m.lineTo(10, 10)
    m.lineTo(0, 6)
    m.lineTo(-10, 10)
    m.closePath()
    m.fill()
    m.stroke()
  }
  const ray = new Ray(),
    hit = new Vector3()
  function obstructed(origin: Vector3, end: Vector3) {
    ray.origin.copy(origin)
    ray.direction.subVectors(end, origin).normalize()
    const range = origin.distanceToSquared(end)
    for (const b of blockers)
      if (ray.intersectBox(b, hit) && hit.distanceToSquared(origin) < range) return true
    return false
  }
  return {
    draw,
    route,
    field,
    canvas: c,
    blockers,
    reserveLane,
    obstructed,
    walkable: (x: number, z: number) => !!pass[index(x, z)],
  }
}

function drawPool(m: CanvasRenderingContext2D, scale: number, wide: boolean, p: Point) {
  const half = CITY.buf.halfSpan * scale
  m.save()
  m.scale(1 / scale, 1 / scale)
  m.strokeStyle = '#5de3ef'
  m.lineWidth = wide ? 1.2 : 2
  m.strokeRect(-half, -half, half * 2, half * 2)
  for (const g of gates) {
    const q = g.point(CITY.buf.halfSpan)
    m.save()
    m.translate(q.x * scale, q.z * scale)
    m.rotate(g.vertical ? (g.sign === 1 ? Math.PI : 0) : (g.sign * Math.PI) / 2)
    const r = wide ? 3.2 : 6
    m.fillStyle = '#96ffdf'
    m.beginPath()
    m.moveTo(-r, -r)
    m.lineTo(r, -r)
    m.lineTo(0, r)
    m.fill()
    m.restore()
  }
  // Keep the location arrow legible when crossing the centre.
  const offset = Math.abs(p.x) < 35 && Math.abs(p.z) < 32 ? (p.z >= 0 ? -1 : 1) * (wide ? 11 : 24) : 0
  m.translate(0, offset)
  m.textAlign = 'center'
  m.textBaseline = 'middle'
  const size = wide ? 10 : 20
  m.font = '800 ' + size + 'px "Barlow Condensed", sans-serif'
  m.lineJoin = 'round'
  m.lineWidth = wide ? 3 : 6
  m.fillStyle = '#edffff'
  m.strokeStyle = '#05394c'
  const labels = wide ? ['BUFFER POOL'] : ['BUFFER', 'POOL']
  labels.forEach((label, i) => {
    const y = (i - (labels.length - 1) * 0.5) * size * 0.95
    m.strokeText(label, 0, y)
    m.fillText(label, 0, y)
  })
  m.restore()
}
