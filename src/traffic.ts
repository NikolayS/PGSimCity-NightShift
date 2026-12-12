import type { Flow } from './circuit'
import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { CITY, CONDUIT, ROUTES, backendX, backendPid, rid, routeCurve } from '../upstream/src/world/layout'
import { N_BACKEND_SLOTS, type FlowRequest, type SimState } from '../upstream/src/core/types'

const routes = new Map<string, { slot: number; label: string; color: number; offset: number }>()
for (let slot = 0; slot < N_BACKEND_SLOTS; slot++) {
  routes.set(rid.query(slot), { slot, label: 'SQL request', color: 0x66ddff, offset: 0.58 })
  routes.set(rid.result(slot), { slot, label: 'Result', color: 0x47ffac, offset: 0.58 })
  routes.set(rid.bufReq(slot), { slot, label: 'Buffer request', color: 0x75a8ff, offset: 0 })
  routes.set(rid.bufRet(slot), { slot, label: 'Buffer return', color: 0xafa2ff, offset: 0 })
}
export function routeFor(req: FlowRequest) {
  return req.source === 'model' ? routes.get(req.route) : undefined
}

// A housing around the bright cargo, with a dark frame, four ducted fans,
// landing skids, flight lights and a band of coloured glass. Three draws per fleet.
function airframe() {
  const body: T.BufferGeometry[] = [],
    lights: T.BufferGeometry[] = [],
    vanes: T.BufferGeometry[] = []
  function add(
    list: T.BufferGeometry[],
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    tint: number,
  ) {
    // Keep the fans and ducts indexed across the whole fleet. Only the
    // rounded panels need indexing before these parts can be merged.
    const geom = g.index ? g : mergeVertices(g)
    const c = new T.Color(tint),
      cols = new Float32Array(geom.attributes.position.count * 3)
    for (let i = 0; i < cols.length; i += 3) c.toArray(cols, i)
    geom.setAttribute('color', new T.BufferAttribute(cols, 3))
    list.push(geom.translate(x, y, z))
  }
  const steel = 0x61798c,
    rubber = 0x101a24,
    silver = 0xb3c9cf
  add(body, new RoundedBoxGeometry(1.35, 0.76, 1.9, 2, 0.19), 0, 0, 0, rubber)
  add(body, new RoundedBoxGeometry(1.45, 0.43, 1.62, 2, 0.16), 0, 0.23, -0.04, silver)
  add(lights, new RoundedBoxGeometry(1.397, 0.14, 1.965, 2, 0.065), 0, 0.06, 0, 0xffffff)
  for (let i = 0; i < 9; i++)
    add(body, new T.BoxGeometry(1.1, 0.055, 0.046), 0, -0.38, i * 0.14 - 0.62, steel)
  for (const x of [-1, 1]) {
    add(body, new T.BoxGeometry(0.09, 0.08, 1.53), x * 0.47, -0.58, 0, silver)
    for (const z of [-1, 1]) {
      add(body, new T.BoxGeometry(0.075, 0.24, 0.08), x * 0.47, -0.46, z * 0.51, steel)
      add(body, new T.BoxGeometry(0.74, 0.16, 0.2).rotateY(-x * z * 0.48), x * 0.82, 0.07, z * 0.57, steel)
      add(body, new T.CylinderGeometry(0.102, 0.09, 0.26, 10), x * 1.16, 0.12, z * 0.73, rubber)
      add(
        body,
        new T.TorusGeometry(0.407, 0.069, 6, 22).rotateX(Math.PI / 2),
        x * 1.16,
        0.12,
        z * 0.73,
        steel,
      )
      add(
        lights,
        new T.TorusGeometry(0.409, 0.022, 5, 22).rotateX(Math.PI / 2),
        x * 1.16,
        0.063,
        z * 0.73,
        0xffffff,
      )
      add(vanes, new T.CircleGeometry(0.372, 20).rotateX(-Math.PI / 2), x * 1.16, 0.12, z * 0.73, 0xffffff)
      add(lights, new T.SphereGeometry(0.058, 8, 6), x * 0.48, -0.16, z * 0.92, 0xffffff)
      add(body, new T.BoxGeometry(0.075, 0.62, 0.12), x * 0.66, -0.035, z * 0.56, steel)
    }
    for (let i = 0; i < 6; i++)
      add(body, new T.BoxGeometry(0.096, 0.17, 0.043), x * 0.69, -0.15, i * 0.13 - 0.31, steel)
  }
  add(body, new T.CylinderGeometry(0.25, 0.24, 0.16, 16).rotateX(Math.PI / 2), 0, -0.046, 0.96, steel)
  add(body, new T.CylinderGeometry(0.2, 0.2, 0.09, 16).rotateX(Math.PI / 2), 0, -0.046, 1.07, rubber)
  add(lights, new T.SphereGeometry(0.134, 14, 10), 0, -0.046, 1.088, 0xffffff)
  return [body, lights, vanes].map((gs) => mergeGeometries(gs))
}

type Flight = { route: string; t: number; speed: number; metresPerSecond: number }
export const trafficScale = 0.2
const capacity = 96
const tokens = 6
export function createTraffic(scene: T.Scene, eye?: T.Vector3) {
  const [frame, glass, fan] = airframe()
  const body = new T.InstancedMesh(
    frame,
    new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.54,
      roughness: 0.32,
      emissive: 0x0a1928,
    }),
    capacity + tokens,
  )
  const lights = new T.InstancedMesh(
    glass,
    new T.MeshBasicMaterial({ vertexColors: true }),
    capacity + tokens,
  )
  const blades = new T.InstancedMesh(
    fan,
    new T.MeshBasicMaterial({
      color: 0x95afc9,
      transparent: true,
      opacity: 0.34,
      side: T.DoubleSide,
      forceSinglePass: true, // Flat fan discs have no second surface to sort.
      depthWrite: false,
    }),
    capacity + tokens,
  )
  // Preserve routes, silhouettes and signal colour at distance. Only nearby
  // pilots need the duct rims, vanes and recessed panels.
  const shell = new T.InstancedMesh(
    new T.BoxGeometry(1.39, 0.85, 1.9),
    new T.MeshStandardMaterial({ color: 0x596e7f, metalness: 0.4, roughness: 0.42 }),
    capacity + tokens,
  )
  const runningLights: T.BufferGeometry[] = [new T.BoxGeometry(1.43, 0.16, 1.95)]
  for (const x of [-1.16, 1.16])
    for (const z of [-0.73, 0.73])
      runningLights.push(new T.CylinderGeometry(0.41, 0.41, 0.1, 7, 1, true).translate(x, 0.125, z))
  const dots = new T.InstancedMesh(
    mergeGeometries(runningLights),
    new T.MeshBasicMaterial(),
    capacity + tokens,
  )
  const fleet = [body, lights, blades]
  const distant = [shell, dots]
  const parts = [...fleet, ...distant]
  for (const m of parts) {
    m.frustumCulled = false
    m.count = 0
    m.name = 'Night Shift / flight'
    scene.add(m)
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  const flights: Flight[] = []
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  function receive(req: FlowRequest) {
    if (!routeFor(req)) return false
    const curve = routeCurve(req.route)!
    // Opposing packets use opposite sides of the same conduit.
    if (
      flights.length < capacity - N_BACKEND_SLOTS &&
      !flights.some((f) => f.route === req.route && (f.t < 0.06 || reduced.matches))
    ) {
      const metresPerSecond = req.speed ?? ROUTES[req.route].speed
      flights.push({
        route: req.route,
        t: 0,
        metresPerSecond,
        speed: metresPerSecond / curve.getLength(),
      })
    }
    return true
  }
  const pose = new T.Object3D(),
    direction = new T.Vector3(),
    ahead = new T.Vector3(0, 0, 1)
  const offset = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    color = new T.Color()
  const locations = Array.from({ length: capacity }, () => ({
    pos: new T.Vector3(),
    velocity: new T.Vector3(),
    label: '',
    pid: 0,
    color: 0,
  }))
  let count = 0,
    close = 0,
    far = 0
  function instance(tint: number, range: number, brightness = 1) {
    pose.updateMatrix()
    if (eye && eye.distanceToSquared(pose.position) > range * range) {
      for (const m of distant) m.setMatrixAt(far, pose.matrix)
      dots.setColorAt(far++, color.setHex(tint).multiplyScalar(2.9 * brightness))
    } else {
      for (const m of fleet) m.setMatrixAt(close, pose.matrix)
      lights.setColorAt(close++, color.setHex(tint).multiplyScalar(3.5 * brightness))
    }
  }
  function place(slot: number, label: string, tint: number, scale: number, speed = 0) {
    pose.scale.setScalar(scale)
    instance(tint, 46)
    const p = locations[count++]
    p.label = label
    p.pid = backendPid(slot)
    p.color = tint
    p.pos.copy(pose.position)
    p.velocity.copy(direction).multiplyScalar(speed)
  }
  let zone: T.Object3D | undefined,
    status: Flow = 'flow',
    clock = 0,
    previousStatus: Flow = 'flow',
    transition = 0
  // The miniature lane is separate from PGSimCity's real sampled flights.
  // Use spare instances, never emit a synthetic PID, route, sound or query.
  function localFleet(dt: number) {
    if (!zone || !zone.visible || (eye && eye.distanceToSquared(zone.position) > 80 * 80)) return
    clock += dt / trafficScale
    transition += dt / trafficScale
    const held = status === 'wait' || status === 'offline',
      retry = status === 'retry'
    const tint = {
      ready: 0x52ffa6,
      wait: 0xff5238,
      offline: 0xff442d,
      slow: 0xffb342,
      retry: 0xffc156,
      flow: 0x50daff,
    }[status]
    for (let j = 0; j < tokens; j++) {
      const u = reduced.matches
        ? (j + 0.5) / tokens
        : (clock / (status === 'slow' ? 6 : 2.5) + j / tokens) % 1
      const release = reduced.matches
        ? 0
        : T.MathUtils.smoothstep((clock / 1.5 + j * 0.044) % 1, 0.45, 0.95)
      const stop = 1.45 - j * 0.53
      let x = 4 * u - 2,
        scale = Math.min(1, 12 * u, 12 * (1 - u))
      if (held || retry) {
        const join = reduced.matches ? 1 : T.MathUtils.smoothstep(transition - j * 0.32, 0, 0.7)
        x = -2 + (2 + stop) * join + (retry ? release * 0.47 : 0)
        scale = Math.min(1, join * 4) * (retry ? 1 - release : 1)
      } else if (
        !reduced.matches &&
        (previousStatus === 'wait' || previousStatus === 'offline' || previousStatus === 'retry')
      ) {
        const exit = transition - j * 0.16
        if (exit < 0.9) {
          x = stop + (2 - stop) * T.MathUtils.smoothstep(exit, 0, 0.9)
          scale = Math.min(1, (2 - x) * 4)
        } else scale *= T.MathUtils.smoothstep(exit, 0.9, 1.45)
      }
      pose.position.set(x, 3.07 + (reduced.matches ? 0 : 0.025 * Math.sin(clock * 4 + j)), 0)
      pose.position.applyMatrix4(zone.matrixWorld)
      pose.rotation.set(0, zone.rotation.y + Math.PI / 2, 0)
      pose.scale.setScalar(0.17 * scale)
      // These quarter-size craft keep their coloured beacons on approach.
      // Only draw the full duct and fan assemblies near the console.
      instance(tint, 18, 0.26)
    }
  }
  function update(dt: number, s: SimState) {
    close = far = count = 0
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i]
      f.t += dt * f.speed
      if (f.t >= 1) {
        flights.splice(i, 1)
        continue
      }
      const r = routes.get(f.route)!,
        c = routeCurve(f.route)!,
        t = reduced.matches ? 0.5 : f.t
      c.getPointAt(t, pose.position)
      c.getTangentAt(t, direction)
      pose.quaternion.setFromUnitVectors(ahead, direction)
      pose.position.addScaledVector(offset.crossVectors(direction, up).normalize(), r.offset)
      place(
        r.slot,
        r.label,
        r.color,
        0.87 * Math.min(1, t * 16, (1 - t) * 11),
        reduced.matches ? 0 : f.metresPerSecond * trafficScale,
      )
    }
    // A held request is a state marker at the backend, not an invented reply.
    for (const b of s.backends) {
      if (b.state !== 'blocked') continue
      const slot = b.slot
      pose.position.set(
        backendX(slot),
        CONDUIT.y - 1.2 + (reduced.matches ? 0 : Math.sin(s.t * 5 + slot) * 0.18),
        CITY.backend.z - 9,
      )
      pose.rotation.set(0, Math.PI + (reduced.matches ? 0 : 0.16 * Math.sin(s.t * 4 + slot)), 0)
      place(slot, 'Lock wait', 0xff3928, 0.78)
    }
    localFleet(dt)
    for (const m of parts) {
      m.count = m === shell || m === dots ? far : close
      m.visible = m.count > 0
      if (m.visible) {
        m.instanceMatrix.needsUpdate = true
        if (m.instanceColor) m.instanceColor.needsUpdate = true
      }
    }
  }
  return {
    receive,
    mission(target?: T.Object3D, state: Flow = 'flow') {
      if (zone !== target || status !== state) {
        previousStatus = zone === target ? status : 'flow'
        transition = 0
      }
      zone = target
      status = state
    },
    update,
    clear() {
      flights.length = count = 0
    },
    locations,
    get count() {
      return count
    },
  }
}
