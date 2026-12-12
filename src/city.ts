import { createGround } from '../upstream/src/world/ground'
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
import { createBufferWater } from '../upstream/src/engine/water'
import { createCollisionWorld, DEFAULT_EXCLUDE_IDS } from '../upstream/src/engine/collision'
import { createSim } from '../upstream/src/sim/model'
import { cases, sites, siteCase } from './shift'
import { navigation } from './navigation'
import { signals } from './signals'
import { sign } from './materials'

export async function buildCity(container: HTMLElement) {
  const bus = createBus(),
    registry = new Registry(),
    theme = createTheme()
  const gfx = createRenderer(container, bus)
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
  const flows = createFlows(scene, bus, gfx.quality, theme)
  const probe = new T.Vector3()
  function floor(x: number, z: number) {
    return collision.groundAt(probe.set(x, 1, z), 1.5) ?? 0
  }
  const stations = sites.map((q, i) => {
    const group = new T.Group(),
      accent = new T.MeshBasicMaterial({ color: 0xffb540 })
    const housing = new T.MeshStandardMaterial({ color: 0x2f4152, roughness: 0.33, metalness: 0.52 })
    group.position.set(q.x, floor(q.x, q.z), q.z)
    group.rotation.y = (q.face * Math.PI) / 2
    function box(y: number, w: number, h: number, d: number, mat: T.Material) {
      const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
      mesh.position.y = y
      group.add(mesh)
    }
    box(0.13, 1.65, 0.26, 1.05, housing)
    box(1.2, 1.41, 2.4, 0.79, housing)
    box(2.44, 1.46, 0.12, 0.82, accent)
    box(0.64, 1.42, 0.09, 0.8, accent)
    const screen = new T.Mesh(
      new T.PlaneGeometry(1.3, 1.31),
      new T.MeshBasicMaterial({
        map: sign('0' + (siteCase[i] + 1) + (i > 4 ? 'B' : ''), 1, '#ffc864', '#021120', 'DBA  /  ACCESS'),
      }),
    )
    screen.position.set(0, 1.54, 0.4)
    group.add(screen)
    for (let side = 1; side < 4; side++) {
      const panel = screen.clone()
      panel.rotation.y = (side * Math.PI) / 2
      panel.position.set(Math.sin(panel.rotation.y) * 0.71, 1.54, Math.cos(panel.rotation.y) * 0.4)
      if (side % 2) panel.scale.set(0.56, 0.64, 1)
      group.add(panel)
    }
    const marker = new T.Mesh(new T.OctahedronGeometry(0.51), accent)
    marker.position.y = 3.7
    group.add(marker)
    scene.add(group)
    group.updateMatrixWorld(true)
    collision.addBox(new T.Box3().setFromObject(group.children[1]), 'metal')
    return { group, marker, accent }
  })
  const night = await nightlife(scene, ground.group, collision)
  const nav = navigation(collision),
    path = signals(scene, collision)
  collision.setDynamicSolids(
    registry
      .all()
      .filter((d) => d.id === 'client.pool' || d.id.startsWith('autovac.worker.'))
      .map((d) => d.object),
  )
  let last = 0,
    first = true,
    active = -1
  function render(t: number, count = 0, target = count) {
    const dt = Math.min(0.1, Math.max(0.001, t - last))
    last = t
    // Ambient traffic runs at one fifth speed once a case opens. Terminal evidence
    // is sampled separately so walking slowly cannot time out the player's case.
    if (active !== count) {
      active = count
      sim.reset()
      sim.runScenario(cases[count]?.scenario ?? null)
      if (count === 3) sim.setKnob('walGArchiveCredentialsValid', false)
    }
    sim.update(dt * 0.2)
    water.update(dt, dt)
    for (const m of modules) m.update(dt, sim.state, sim.state.t)
    collision.syncDynamic()
    flows.update(dt)
    for (let i = 0; i < stations.length; i++) {
      const s = stations[i]
      s.group.visible = i < 5 || target === i || siteCase[i] < count
      s.marker.visible = i === target
      s.marker.position.y = 3.68 + 0.19 * Math.sin(t * 3)
      s.marker.rotation.y = t
      s.accent.color
        .setHex(siteCase[i] < count ? 0x48ffaf : 0xf0941e)
        .multiplyScalar(i === target ? 1.27 : 1)
    }
    night(t, gfx.quality.level === 'low', target === 5 ? 0 : -1)
    gfx.render(dt)
    if (first) {
      setThemeMode('night', { persist: false })
      first = false
      gfx.render(0)
    }
  }
  return { render, camera, path, nav, collision, stations, registry, gfx, floor, sim }
}
