import * as T from 'three'
import type { Point } from './shift'
import type { CollisionWorld } from '../upstream/src/engine/collision'

// Following the survey route is optional. Gates sit on a dry, reachable part of
// the current path and give a short speed boost without affecting the DBA score.
export function signals(scene: T.Scene, collision: CollisionWorld) {
  const ring = new T.Group()
  const cyan = new T.MeshBasicMaterial({ color: new T.Color(0x38deff).multiplyScalar(2.6) })
  const halo = new T.Mesh(new T.TorusGeometry(1.68, 0.056, 7, 44), cyan)
  ring.add(halo)
  const spin = new T.Group()
  for (let j = 0; j < 4; j++) {
    const arc = new T.Mesh(new T.TorusGeometry(1.88, 0.037, 5, 15, 0.92), cyan)
    arc.rotation.z = (j * Math.PI) / 2
    spin.add(arc)
  }
  ring.add(spin)
  const shape = new T.Shape()
  shape.moveTo(-0.38, -0.18)
  shape.lineTo(0, 0.21)
  shape.lineTo(0.38, -0.18)
  shape.lineTo(0.38, -0.02)
  shape.lineTo(0, 0.4)
  shape.lineTo(-0.38, -0.02)
  const arrows = new T.InstancedMesh(
    new T.ShapeGeometry(shape),
    new T.MeshBasicMaterial({ color: 0xffbe4c, side: T.DoubleSide }),
    12,
  )
  arrows.frustumCulled = false
  scene.add(ring, arrows)
  const probe = new T.Vector3(),
    pose = new T.Object3D()
  const level = (p: Point) => p.y ?? collision.groundAt(probe.set(p.x, 4, p.z), 5) ?? 0
  let last = -1,
    threshold = 0,
    until = 0,
    ready = false
  const clear = () => {
    ring.visible = false
    arrows.count = 0
    ready = false
  }
  clear()
  function update(p: Point, path: Point[], target: number, t: number) {
    clear()
    if (last !== target) {
      last = target
      threshold = path.length - 40
      until = 0
    }
    if (path.length <= 3) return
    for (let k = 3; k < Math.min(39, path.length - 1); k += 3) {
      const a = path[k],
        b = path[k + 1]
      pose.position.set(a.x, level(a) + (a.y === undefined ? 0.12 : 0.22), a.z)
      pose.rotation.set(
        -Math.PI / 2 + (a.y !== undefined && b.y !== undefined ? Math.atan(b.y - a.y) : 0),
        Math.atan2(a.x - b.x, a.z - b.z),
        0,
        'YXZ',
      )
      pose.updateMatrix()
      arrows.setMatrixAt(arrows.count++, pose.matrix)
    }
    arrows.instanceMatrix.needsUpdate = true
    if (threshold < 15 || path[0]?.y !== undefined) return
    const ahead = path.length - threshold
    if (ahead < -4) {
      threshold -= 82
      return
    }
    if (ahead > 55) return
    const k = Math.max(1, ahead)
    const a = path[k],
      b = path[k + 1]
    if (a.y !== undefined) return
    ring.visible = true
    ring.position.set(a.x, level(a) + 1.35, a.z)
    ring.rotation.y = Math.atan2(a.x - b.x, a.z - b.z)
    spin.rotation.z = t * 1.4
    ready = ahead <= 10
    cyan.color.setHex(ready ? 0xb0ffcd : 0x35dbff).multiplyScalar(ready ? 3 : 1.6)
  }
  return {
    update,
    clear,
    reset() {
      last = -1
      until = 0
      clear()
    },
    get ready() {
      return ready
    },
    fire(t: number) {
      if (!ready) return false
      threshold -= 82
      until = t + 3
      ready = false
      ring.visible = false
      return true
    },
    boost: (t: number) => t < until,
  }
}
