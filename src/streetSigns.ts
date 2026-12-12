import * as T from 'three'
import { CITY } from '../upstream/src/world/layout'
import { gates } from './pool'
import { posts, streets } from './streets'
import { surface, texture } from './materials'

const width = 896,
  row = 176,
  rows = streets.length + 1 + gates.length
function plates() {
  const c = surface(width, row * rows)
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
  // The swimmer faces the approach. A gold arrow faces the water.
  for (let i = 0; i <= gates.length; i++) {
    const exit = gates[i - 1]
    c.save()
    c.translate(0, (streets.length + i) * row)
    const accent = exit ? '#ffcb69' : '#69fff0'
    const paint = c.createLinearGradient(0, 0, width, row)
    paint.addColorStop(0, '#015061')
    paint.addColorStop(1, '#031628')
    c.fillStyle = paint
    c.fillRect(0, 0, width, row)
    c.strokeStyle = accent
    c.lineWidth = 4
    c.beginPath()
    c.roundRect(9, 9, width - 18, row - 18, 12)
    c.stroke()
    c.fillStyle = accent
    c.beginPath()
    c.roundRect(21, 21, 137, 134, 8)
    c.fill()
    c.strokeStyle = c.fillStyle = '#02283b'
    c.lineWidth = 13
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    if (exit) {
      c.moveTo(53, 83)
      c.lineTo(90, 48)
      c.lineTo(127, 83)
      c.moveTo(90, 49)
      c.lineTo(90, 129)
    } else {
      c.arc(119, 70, 14, 0, 2 * Math.PI)
      c.fill()
      c.beginPath()
      c.moveTo(51, 62)
      c.lineTo(80, 48)
      c.lineTo(99, 84)
      c.lineTo(65, 93)
      c.stroke()
      c.lineWidth = 8
      c.beginPath()
      for (const y of [105, 126]) {
        c.moveTo(38, y)
        for (let j = 0; j < 4; j++) c.quadraticCurveTo(51 + j * 26, y + (j % 2 ? 13 : -13), 64 + j * 26, y)
      }
    }
    c.stroke()
    c.fillStyle = '#efffff'
    c.font = '800 136px "Barlow Condensed", sans-serif'
    c.fillText(exit ? 'EXIT' : 'BUFFER POOL', 187, 134, exit ? 225 : 637)
    c.fillStyle = accent
    if (exit) {
      c.font = '800 87px "Barlow Condensed", sans-serif'
      c.fillText(exit.side.toUpperCase(), 445, 101, 397)
      c.font = '500 36px "IBM Plex Mono",monospace'
      c.fillText('C A U S E W A Y', 450, 143, 390)
    }
    for (const y of [43, 74, 105, 136]) c.fillRect(849, y - 6, 14, 12)
    c.restore()
  }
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
        uv.push((a + 1) / 2, 1 - (id + (1 - b * 0.98) / 2) / rows)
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
  for (const [i, gate] of gates.entries()) {
    const dx = Number(gate.vertical),
      dz = 1 - dx
    const { top } = CITY.deck
    const radius = CITY.buf.halfSpan + 0.74
    function arch(at: number, base: number, height: number, span: number, basin: boolean) {
      const { x, z } = gate.point(at),
        y = base + height,
        w = span + 0.85,
        h = (w * row) / width
      const metal = 0x173544
      for (const side of [-1, 1]) {
        const a = gate.point(at, (side * span) / 2)
        box(a.x, base + height / 2, a.z, 0.25, height, 0.25, metal)
        footprint(a.x, a.z, 0.25, 0.25, y)
        box(a.x, base + 1.48, a.z, 0.265, 1.74, 0.265, 0x4bffec, 0.88)
        box(a.x, base + 0.42, a.z, 0.37, 0.83, 0.37, metal)
        for (const offset of [0.35, 0.55]) box(a.x, base + offset, a.z, 0.38, 0.09, 0.38, 0xffbc55, 1.1)
        if (basin) {
          // Parallel lights trace the ramp on the deck side of the curb.
          for (let j = 0; j < 4; j++) {
            const b = gate.point(at + 1.2 + j * 1.18, side * (span / 2 - 0.6))
            box(b.x, top + 0.075, b.z, dx * 0.17 + dz * 0.77, 0.04, dx * 0.77 + dz * 0.17, 0x37ddd7, 1.1)
          }
        }
      }
      box(x, y, z, dx * w + dz * 0.33, h + 0.15, dz * w + dx * 0.33, metal)
      box(x, y + h / 2 + 0.087, z, dx * w + dz * 0.36, 0.055, dz * w + dx * 0.36, 0x63ffed, 1.1)
      for (const side of [-1, 1]) {
        const face = gate.sign * side,
          id = streets.length + (side > 0 ? 0 : 1 + i)
        const n = pos.length / 3
        for (const [a, b] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          pos.push(
            x + face * ((dx * a * w) / 2 + dz * 0.17),
            y + (b * h) / 2,
            z + face * (dx * 0.17 - (dz * a * w) / 2),
          )
          uv.push((a + 1) / 2, 1 - (id + (1 - b * 0.98) / 2) / rows)
        }
        indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
      }
    }
    arch(radius, top, 4.28, gate.width + 0.68, true)
    arch((gate.vertical ? CITY.pit.z : CITY.pit.x) - 12, gate.vertical ? 0.95 : 1.4, 3.91, 7.35, false)
  }
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  mesh.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  mesh.setIndex(indices)
  const material = new T.MeshBasicMaterial({ map: plates() })
  material.color.multiplyScalar(0.55)
  material.userData.pgTheme = true
  const boards = new T.Mesh(mesh, material)
  boards.name = 'Night Shift street and pool signs'
  scene.add(boards)
}
