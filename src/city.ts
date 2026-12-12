import { loadMarks } from './marks'
import { contactMap } from './streetLight'
import type { Loader } from './boot'
import { crew } from './crew'
import { CITY, DISTRICT_BOUNDS, bufferPoolSurfaceY } from '../upstream/src/world/layout'
import { streetBloom } from './bloom'
import { createGround } from '../upstream/src/world/ground'
import { graveyard } from './graveyard'
import { nightlife } from './night'
import { createShmem } from '../upstream/src/world/shmem'
import { createClients } from '../upstream/src/world/clients'
import { createBackends } from '../upstream/src/world/backends'
import { createWal } from '../upstream/src/world/wal'
import { createStorage } from '../upstream/src/world/storage'
import { createMaintenance } from '../upstream/src/world/maintenance'
import { createReplication } from '../upstream/src/world/replication'
import { createPlanner } from '../upstream/src/world/planner'
import { createContinuity } from '../upstream/src/world/continuity'
import { createAccess } from '../upstream/src/world/access'
import type { AccessModule } from '../upstream/src/world/access'
import { createControlCenterWorld } from '../upstream/src/world/control-center'
import { createWorldHandles } from '../upstream/src/world/handles'
import { createSilhouetteDetails } from '../upstream/src/world/silhouette'
import * as T from 'three'
import { createBus } from '../upstream/src/core/bus'
import { Registry } from '../upstream/src/core/registry'
import { createTheme, setThemeMode } from '../upstream/src/core/theme'
import type { WorldContext, WorldModule } from '../upstream/src/core/types'
import { createRenderer } from '../upstream/src/engine/renderer'
import { createRoads } from '../upstream/src/engine/roads'
import { createFlows } from '../upstream/src/engine/flows'
import { inPool } from './pool'
import { createBufferWater } from '../upstream/src/engine/water'
import { createCollisionWorld, DEFAULT_EXCLUDE_IDS } from '../upstream/src/engine/collision'
import { createSim } from '../upstream/src/sim/model'
import { cases, sites, siteCase, storageSite } from './shift'
import { navigation } from './navigation'
import { signals } from './signals'
import { createTraffic, trafficScale } from './traffic'
import { terminalHousing } from './console'

export async function buildCity(container: HTMLElement, film: boolean, loader: Loader) {
  const artwork = loadMarks()
  const bus = createBus(),
    registry = new Registry(),
    theme = createTheme()
  const gfx = createRenderer(container, bus)
  if (!film) gfx.setQuality('reduced')
  const { scene, camera } = gfx
  camera.near = 0.095
  camera.updateProjectionMatrix()
  const sim = createSim(bus)
  const ctx: WorldContext = {
    scene,
    camera,
    bus,
    theme,
    quality: gfx.quality,
    sim: sim.state,
    register: (d) => registry.register(d),
    flow: (r) => bus.emit('flow', r),
  }
  const modules: WorldModule[] = []
  function add<T extends WorldModule>(m: T) {
    modules.push(m)
    scene.add(m.group)
    return m
  }

  const ground = add(createGround(ctx)),
    memory = add(createShmem(ctx)),
    access: AccessModule = add(createAccess(ctx))
  for (const factory of [
    createClients,
    createBackends,
    createWal,
    createStorage,
    createMaintenance,
    createWorldHandles,
    createReplication,
    createPlanner,
    createContinuity,
    createControlCenterWorld,
    createSilhouetteDetails,
  ])
    add(factory(ctx))
  for (const m of modules) {
    m.setDetail?.(2)
    if (['clients', 'backends', 'wal', 'maintenance', 'continuity'].includes(m.id))
      m.update(0, sim.state, sim.state.t)
  }
  scene.updateMatrixWorld(true)
  const collision = createCollisionWorld()
  collision.build(registry, { excludeIds: [...DEFAULT_EXCLUDE_IDS, 'shmem.deck'] })
  collision.addWalkable(ground.group, 'ground')
  collision.addWalkable(memory.group.getObjectByName('shmem.deck')!, 'deck')
  collision.addPublished(scene)
  access.installCollision(collision)
  collision.stepHeight = 0.82
  const water = createBufferWater(scene, gfx.quality, { camera, buffers: sim.state.buffers })
  scene.add(water.group, createRoads(theme))
  const flights = createTraffic(scene, camera.position)
  // Route each sampled event once, with upstream's renderer handling the rest.
  const flows = createFlows(scene, createBus(), gfx.quality, theme)
  // The overview model uses metre-sized freight to read at altitude.
  // Keep the route and colour, but scale non-drone cargo down at eye level.
  const freight = scene.getObjectByName('flows:packets') as T.InstancedMesh<
    T.BufferGeometry,
    T.MeshBasicMaterial
  >
  // Our night material owns its shader. The upstream theme pass rewrites
  // onBeforeCompile on every unowned mesh at the first render.
  freight.material.userData.pgTheme = true
  freight.material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float eyeDist = distance(instanceMatrix[3].xyz, cameraPosition);
      transformed *= smoothstep(1.25, 6., eyeDist) * mix(.26,.91,smoothstep(10.,85.,eyeDist));
    `,
    )
  }
  bus.on('flow', (r) => {
    if (!flights.receive(r)) flows.emit(r)
  })
  bus.on('quality', () => flows.setQuality(gfx.quality))
  const probe = new T.Vector3()
  function floor(x: number, z: number) {
    return collision.groundAt(probe.set(x, 1, z), 1.5) ?? 0
  }
  await artwork
  const stations = sites.map((q, i) => {
    const station = terminalHousing(i)
    const { group, housing } = station
    group.position.set(q.x, q.y ?? floor(q.x, q.z), q.z)
    group.rotation.y = (q.face * Math.PI) / 2
    const marker = new T.Mesh(
      new T.TorusGeometry(0.34, 0.039, 7, 4),
      new T.MeshBasicMaterial({ color: 0xffbb42 }),
    )
    marker.position.y = 3.7
    group.add(marker)
    scene.add(group)
    group.updateMatrixWorld(true)
    collision.addBox(new T.Box3().setFromObject(housing), 'metal')
    return Object.assign(station, { marker })
  })
  const lamp = new T.PointLight(0xffae49, 4.2, 7, 2)
  const fill = new T.PointLight(0x84caff, 9, 9, 1.6)
  scene.add(lamp, fill)
  const relay = new T.Mesh(
    new T.OctahedronGeometry(0.25),
    new T.MeshBasicMaterial({ color: new T.Color(0x40ffdf).multiplyScalar(2.5), wireframe: true }),
  )
  relay.position.set(0, 9.68, -144.5)
  scene.add(relay)
  const bloom = streetBloom(gfx)
  const glow = { enabled: true }
  try {
    glow.enabled = localStorage.getItem('nightShift.bloom') !== 'false'
  } catch {}
  const { night, occlusion, light, cage, wetAt, detail, splash } = await nightlife(
    scene,
    ground.group,
    collision,
    loader,
  )
  const garden = graveyard(scene, collision, detail)
  const nav = navigation(collision),
    staff = crew(scene, nav, floor, light),
    path = signals(scene, collision)
  occlusion.value = contactMap(nav.blockers)
  collision.setDynamicSolids(
    registry
      .all()
      .filter((d) => d.id === 'client.pool' || d.id.startsWith('autovac.worker.'))
      .map((d) => d.object),
  )
  // PGSimCity has its own detail levels. Keep structural geometry and all
  // simulation updates, but only draw the finest parts close to a district.
  const zones = modules
    .filter((m) => m.setDetail && DISTRICT_BOUNDS[m.id])
    .map((m) => ({ m, bounds: DISTRICT_BOUNDS[m.id], previous: 2 }))
  const underground = modules.find((m) => m.id === 'storage')!.group
  function details() {
    const { x, z } = camera.position
    // Street level hides the storage hall below the slab until the player
    // reaches the rim. Keep the full upper world and collision mesh in place.
    underground.visible =
      gfx.quality.level === 'ultra' || (Math.abs(x) < CITY.pit.x + 46 && Math.abs(z) < CITY.pit.z + 46)
    for (const zone of zones) {
      const b = zone.bounds
      const distance = Math.hypot(Math.max(0, b.x[0] - x, x - b.x[1]), Math.max(0, b.z[0] - z, z - b.z[1]))
      const level = gfx.quality.level === 'ultra' || distance < 50 ? 2 : distance < 118 ? 1 : 0
      if (zone.previous !== level) {
        zone.m.setDetail!(level)
        zone.previous = level
      }
    }
  }
  let last = 0,
    first = true,
    active = -1
  function render(
    t: number,
    count = 0,
    target = count,
    preview = false,
    recovery = false,
    inspection?: number,
    express?: number,
  ) {
    const dt = Math.min(0.1, Math.max(0.001, t - last))
    last = t
    // Ambient traffic runs at one fifth speed once a case opens. Terminal evidence
    // is sampled separately so walking slowly cannot time out the player's case.
    const workload = preview ? -2 : recovery ? -3 : count
    if (active !== workload) {
      active = workload
      flights.clear()
      sim.reset()
      sim.runScenario(cases[workload]?.scenario ?? null)
      if (preview) {
        for (let i = 0; i < 90; i++) {
          sim.update(1 / 60)
          flights.update(1 / 60, sim.state)
          flows.update(1 / 60)
        }
      }
      if (workload === 3) sim.setKnob('walGArchiveCredentialsValid', false)
    }
    const elapsed = dt * trafficScale
    sim.update(elapsed)
    flights.update(elapsed, sim.state)
    water.update(dt, dt)
    for (const m of modules) m.update(dt, sim.state, sim.state.t)
    collision.syncDynamic()
    flows.update(elapsed)
    for (let i = 0; i < stations.length; i++) {
      const s = stations[i]
      s.group.visible = i < 5 || i === storageSite || target === i || (!recovery && siteCase[i] < count)
      s.marker.visible = i === target && inspection === undefined
      s.marker.position.y = 3.68 + 0.19 * Math.sin(t * 3)
      s.marker.rotation.y =
        Math.atan2(camera.position.x - s.group.position.x, camera.position.z - s.group.position.z) -
        s.group.rotation.y
      const normal = recovery
        ? i === target
          ? 0xff9719
          : 0x59daff
        : siteCase[i] < count
          ? 0x48ffaf
          : 0xf0941e
      s.accent.color
        .setHex(i === target ? (inspection ?? normal) : s.resolved ? 0x48ffaf : normal)
        .multiplyScalar(i === target ? 0.96 : 0.84)
    }
    lamp.color.setHex(inspection ?? 0xffae49)
    lamp.position.copy(stations[target]?.group.position ?? camera.position)
    lamp.position.y += 2.25
    fill.position.copy(camera.position)
    fill.position.y += 0.55
    relay.rotation.y = t * 1.8
    relay.position.y = 9.68 + 0.16 * Math.sin(t * 2)
    garden.update(t, camera.position)
    staff.update(t, camera.position, preview)
    if (!film) details()
    night(
      t,
      gfx.quality.level,
      target === 5 ? 0 : -1,
      camera.position.y,
      camera.position.y < bufferPoolSurfaceY(sim.state.buffers) &&
        inPool(camera.position.x, camera.position.z),
      express,
    )
    // The play loop manages resolution from wall time. Avoid a second,
    // independent preset switch in PGSimCity when running at native refresh.
    if (film || first) gfx.render(dt)
    else if (!glow.enabled) gfx.renderer.render(scene, camera)
    else if (gfx.quality.level === 'reduced') bloom()
    else gfx.renderStill()
    if (first) {
      setThemeMode('night', { persist: false })
      first = false
      gfx.render(0)
    }
  }
  return {
    render,
    glow,
    cage,
    wetAt,
    camera,
    flights,
    splash,
    path,
    nav,
    garden,
    staff,
    relay,
    collision,
    stations,
    registry,
    gfx,
    floor,
    sim,
  }
}
