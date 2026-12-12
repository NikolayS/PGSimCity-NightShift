import * as T from 'three'
import { posts, streets } from './streets'
import { surface, texture } from './materials'

const width = 896,
  row = 176
function plates() {
  const c = surface(width, row * streets.length)
  streets.forEach((street, i) => {
    c.save()
    c.translate(0, i * row)
    const paint = c.createLinearGradient(0, 0, 0, row)
    paint.addColorStop(0, '#148d94')
    paint.addColorStop(0.45, '#006072')
    paint.addColorStop(1, '#033948')
    c.fillStyle = paint
    c.fillRect(0, 0, width, row)
    c.strokeStyle = '#c9f8f2'
    c.lineWidth = 4
    c.beginPath()
    c.roundRect(10, 11, width - 20, row - 22, 12)
    c.stroke()
    c.fillStyle = '#ffe3a2'
    c.beginPath()
    c.arc(85, 88, 50, 0, Math.PI * 2)
    c.fill()
    c.font = '800 67px "Barlow Condensed", sans-serif'
    c.textAlign = 'center'
    c.fillStyle = '#092834'
    c.fillText('PG', 85, 111)
    c.font = '800 133px "Barlow Condensed", sans-serif'
    c.fillStyle = '#efffff'
    c.fillText(street.name, 504, 131, 684)
    for (const x of [22, width - 22])
      for (const y of [24, row - 24]) {
        c.fillStyle = '#082730'
        c.fillRect(x - 4, y - 3, 8, 8)
        c.fillStyle = '#89b7bb'
        c.fillRect(x - 4, y - 4, 8, 5)
      }
    c.restore()
  })
  return texture(c)
}

// One texture atlas and one static draw for both faces of every sign.
// The mounting hardware joins the city's existing metal batch.
export function streetSigns(
  scene: T.Scene,
  box: (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    power?: number,
  ) => void,
  footprint: (x: number, z: number, w: number, d: number, h: number) => void,
) {
  const pos: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  function blade(id: number, x: number, y: number, z: number, dir: number) {
    const horizontal = streets[id].axis === 'x'
    const w = 3.65,
      h = (w * row) / width
    const dx = horizontal ? 1 : 0,
      dz = horizontal ? 0 : 1
    const cx = x + dx * dir * (w / 2 + 0.09),
      cz = z + dz * dir * (w / 2 + 0.09)
    box(x, y, z, 0.21, 0.32, 0.21, 0x647986)
    box(cx, y, cz, dx * w + dz * 0.09, h + 0.05, dz * w + dx * 0.09, 0x223548)
    box(cx, y + h / 2 + 0.036, cz, dx * w + dz * 0.14, 0.028, dz * w + dx * 0.14, 0x84d3dd, 1.13)
    for (const side of [-1, 1]) {
      const n = pos.length / 3
      // Local right vector is (+x) on a south-facing board and (+z) on a west-facing one.
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        pos.push(
          cx + side * ((dx * a * w) / 2 - dz * 0.049),
          y + (b * h) / 2,
          cz + side * ((dz * a * w) / 2 + dx * 0.049),
        )
        uv.push((a + 1) / 2, 1 - (id + (1 - b * 0.98) / 2) / streets.length)
      }
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
  }
  for (const { x, z, east, north, pole, floor = 0 } of posts) {
    if (pole) {
      box(x, floor + 2.23, z, 0.13, 4.46, 0.13, 0x8095a7)
      box(x, floor + 0.68, z, 0.26, 1.36, 0.26, 0x223548)
      box(x, floor + 1.26, z, 0.27, 0.074, 0.27, 0xffb856, 1.1)
      footprint(x, z, 0.26, 0.26, 4.46 + floor)
    }
    if (east !== undefined) blade(east, x, 3.45 + floor, z, Math.sign(x))
    if (north !== undefined) blade(north, x, east === undefined ? 3.45 : 4.3, z, Math.sign(z))
  }
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  mesh.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  mesh.setIndex(indices)
  const material = new T.MeshBasicMaterial({ map: plates() })
  material.color.multiplyScalar(0.55)
  material.userData.pgTheme = true
  const boards = new T.Mesh(mesh, material)
  boards.name = 'Night Shift street signs'
  scene.add(boards)
}
