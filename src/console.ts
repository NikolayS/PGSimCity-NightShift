import { mark } from './marks'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { surface, texture } from './materials'
import { siteCase, sites, storageSite } from './shift'

function display(site: number, incident: string, number: string) {
  const c = surface(1024, 1024),
    n = siteCase[site]
  c.fillStyle = '#080f1a'
  c.fillRect(0, 0, 1024, 1024)
  c.fillStyle = '#193545'
  c.fillRect(0, 0, 1024, 115)
  c.fillStyle = '#9cedff'
  c.font = '500 46px "IBM Plex Mono"'
  c.fillText('PGSIMCITY   /   FIELD ACCESS', 48, 76)
  c.font = '800 508px "Barlow Condensed"'
  c.fillStyle = '#ffb344'
  c.fillText(number || (site === storageSite ? 'B1' : '0' + (n + 1) + (site > 4 ? 'B' : '')), 32, 568, 618)
  c.font = '800 103px "Barlow Condensed"'
  c.fillStyle = '#e2eefa'
  c.fillText(sites[site].area.toUpperCase(), 48, 720, 920)
  c.fillStyle = '#6fcbe8'
  c.fillRect(48, 773, 925, 3)
  c.font = '500 49px "IBM Plex Mono"'
  c.fillText(
    incident ||
      (site === storageSite
        ? 'HEAP STORAGE'
        : ['LOCK MONITOR', 'SNAPSHOT AGE', 'TEMP FILES', 'WAL ARCHIVE', 'REPLAY LAG'][n]),
    48,
    865,
    925,
  )
  mark(c, 'postgres', 698, 219, 268, 298)
  for (let i = 0; i < 62; i++) {
    c.fillStyle = i < 54 ? '#74cce8' : '#324552'
    c.fillRect(48 + 15 * i, 932, 11, 16)
  }
  c.fillStyle = '#010d1e38'
  for (let i = 0; i < 1024; i += 4) c.fillRect(0, i, 1024, 1)
  return texture(c)
}
export function terminalHousing(i: number) {
  const group = new T.Group()
  const shell: T.BufferGeometry[] = [],
    bulbs: T.BufferGeometry[] = []
  const silver = 0x748698,
    rubber = 0x14212b,
    trim = 0xbbcad6
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: number,
    r = 0,
    lit = false,
    tilt = 0,
  ) {
    const raw = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d)
    const m = raw.index ? raw.toNonIndexed() : raw
    const colors = new Float32Array(m.attributes.position.count * 3),
      tint = new T.Color(col)
    for (let j = 0; j < colors.length; j += 3) tint.toArray(colors, j)
    m.setAttribute('color', new T.BufferAttribute(colors, 3))
    ;(lit ? bulbs : shell).push(m.rotateX(tilt).translate(x, y, z))
  }
  part(0, 1.24, 0, 1.45, 2.38, 0.82, rubber, 0.104)
  part(0, 0.1, 0, 1.68, 0.2, 1.12, silver, 0.047)
  part(0, 2.43, 0, 1.65, 0.19, 1.02, silver, 0.06)
  part(0, 2.357, 0, 1.55, 0.046, 1.03, 0xffffff, 0, true)
  part(0, 0.8, 0, 1.5, 0.09, 0.93, 0xffffff, 0, true)
  for (let sign of [-1, 1]) {
    part(sign * 0.713, 1.18, 0, 0.119, 2.31, 0.67, silver, 0.05)
    for (let edge of [-1, 1]) {
      part(sign * 0.675, 1.28, edge * 0.367, 0.097, 2.11, 0.11, trim, 0.027)
      part(sign * 0.671, 1.58, edge * 0.428, 0.032, 0.82, 0.033, 0xffffff, 0, true)
      for (let j = 0; j < 6; j++)
        part(sign * 0.675, 0.32 + j * 0.365, edge * 0.43, 0.042, 0.042, 0.019, rubber)
    }
    for (let j = 0; j < 8; j++) part(sign * 0.772, 0.32 + j * 0.05, 0, 0.03, 0.019, 0.43, rubber)
    part(0, 0.925, sign * 0.494, 1.22, 0.132, 0.388, silver, 0.026, false, -sign * 0.14)
    for (let j = -6; j <= 6; j++)
      for (let k = 0; k < 4; k++)
        part(
          j * 0.079,
          1.011 - k * 0.012,
          sign * (0.441 + k * 0.062),
          0.071,
          0.034,
          0.05,
          j === 6 ? 0xffad38 : rubber,
          0,
          false,
          -sign * 0.14,
        )
    for (let j = 0; j < 5; j++) part(0, 0.328 + j * 0.074, sign * 0.424, 1.08, 0.044, 0.051, silver)
    part(0, 1.69, sign * 0.404, 1.31, 1.315, 0.068, rubber, 0.028)
  }
  const accent = new T.MeshBasicMaterial({ vertexColors: true })
  const housing = new T.Mesh(
    mergeGeometries(shell),
    new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.68,
      roughness: 0.36,
      emissive: 0x0b141b,
    }),
  )
  group.add(housing, new T.Mesh(mergeGeometries(bulbs), accent))
  const mat = new T.MeshBasicMaterial({ map: display(i, '', ''), color:0xdfebf3 })
  let last = ''
  let original = mat.map!
  let monitor: CanvasRenderingContext2D | undefined
  let previous = ''
  let resolved = false
  function clearSignal() {
    if (mat.map !== original) mat.map?.dispose()
    mat.map = original
    monitor = undefined
    previous = ''
    resolved = false
  }
  function assign(name: string, number: string) {
    clearSignal()
    if (name + number === last) return
    last = name + number
    original.dispose()
    mat.map = original = display(i, name.toUpperCase(), number)
  }
  // Paint a real screen in the housing. The side and rear displays use
  // the same map, so approaching from another street gives the same result.
  function signal(status: string, message: string, tint: number) {
    const stamp = status + '|' + message + '|' + tint
    if (stamp === previous) return
    previous = stamp
    resolved = status === 'Verified' || status === 'Stop 1 clear'
    if (!monitor) {
      monitor = surface(512, 512)
      mat.map = texture(monitor)
    }
    const c = monitor
    const ink = '#' + tint.toString(16).padStart(6, '0')
    c.fillStyle = '#04111d'
    c.fillRect(0, 0, 512, 512)
    c.fillStyle = ink + '33'
    c.fillRect(0, 0, 512, 86)
    mark(c, 'postgres', 22, 12, 56, 61)
    c.fillStyle = '#d0edff'
    c.font = '500 32px "IBM Plex Mono"'
    c.fillText(sites[i].area.toUpperCase(), 96, 56, 390)
    c.fillStyle = ink
    c.font = '800 155px "Barlow Condensed"'
    c.fillText(status.toUpperCase(), 18, 267, 470)
    c.fillRect(25, 293, 462, 4)
    c.fillStyle = '#f4fdff'
    c.font = '800 58px "Barlow Condensed"'
    c.fillText(message.toUpperCase(), 24, 379, 462)
    c.fillStyle = ink
    for (let k = 0; k < 22; k++) c.fillRect(25 + k * 21, 436, 15, 34)
    for (let y = 0; y < 512; y += 4) {
      c.fillStyle = '#04111d2e'
      c.fillRect(0, y, 512, 1)
    }
    mat.map!.needsUpdate = true
  }
  for (let side = 0; side < 4; side++) {
    const panel = new T.Mesh(new T.PlaneGeometry(1.19, 1.19), mat)
    panel.rotation.y = (side * Math.PI) / 2
    panel.position.set(Math.sin(panel.rotation.y) * 0.78, 1.69, Math.cos(panel.rotation.y) * 0.442)
    if (side % 2) panel.scale.setScalar(0.49)
    group.add(panel)
  }
  return {
    group,
    accent,
    housing,
    assign,
    signal,
    clearSignal,
    get resolved() {
      return resolved
    },
  }
}
