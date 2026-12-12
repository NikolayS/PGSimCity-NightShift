import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cars } from './shift'
import { random, surface, texture } from './materials'

export function addCars(scene: T.Scene) {
  const c = surface(1024, 512)
  c.fillStyle = '#122030'
  c.fillRect(0, 0, 1024, 512)
  for (let i = 0; i < 64; i++) {
    c.fillStyle = ['#1f3f5d', '#1d3843', '#163654', '#39506a'][i % 4]
    const h = random() * 200 + 34
    c.fillRect(i * 16, 290 - h, 16, h)
    for (let j = 0; j < h / 12; j++) {
      c.fillStyle = random() > 0.77 ? '#ecf6f9' : '#142433'
      c.fillRect(i * 16 + 1, 284 - j * 12, 14, 4)
    }
    c.fillStyle = ['#72e5ff', '#ff6532', '#d5f7ff', '#fff'][i % 4]
    c.fillRect(i * 16, 243 + random() * 16, 10, 5)
  }
  const blur = surface(1024, 512)
  blur.filter = 'blur(6px)'
  blur.drawImage(c.canvas, 0, 0)
  const env = texture(blur)
  env.mapping = T.EquirectangularReflectionMapping
  const paint = (color: number, reflectivity = 0.3) =>
    new T.MeshBasicMaterial({ color, envMap: env, reflectivity, combine: T.MixOperation })
  const glass = paint(0x040b13, 0.27),
    tire = paint(0x0a0c10, 0.028),
    trim = paint(0x202632, 0.09),
    rim = paint(0x627387, 0.64)
  const lamp = (col: number, p: number) =>
    new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(p) })
  const red = lamp(0xff2910, 6.5),
    head = lamp(0xb8ebff, 3.2),
    plate = lamp(0xffcf81, 0.45)
  const groups = new Map<T.Material, T.BufferGeometry[]>()
  for (const [x, z, face, color] of cars) {
    const body = paint(new T.Color(color).multiplyScalar(0.32).getHex(), 0.22)
    const base = new T.Matrix4().makeRotationY((face * Math.PI) / 2).setPosition(x, 0, z)
    const shadow = surface(128, 256)
    shadow.filter = 'blur(9px)'
    shadow.fillStyle = '#000e'
    shadow.fillRect(12, 11, 104, 234)
    const contact = new T.Mesh(
      new T.PlaneGeometry(2.77, 5.36),
      new T.MeshBasicMaterial({ map: texture(shadow), transparent: true, depthWrite: false }),
    )
    contact.position.set(x, 0.015, z)
    contact.rotation.x = -Math.PI / 2
    scene.add(contact)
    function add(m: T.Material, g: T.BufferGeometry, a = 0, y = 0, b = 0) {
      g.translate(a, y, b).applyMatrix4(base)
      if (!groups.has(m)) groups.set(m, [])
      const non = g.index ? g.toNonIndexed() : g
      non.deleteAttribute('uv')
      groups.get(m)!.push(non)
    }
    function bar(m: T.Material, a: number, y: number, b: number, w: number, h: number, d: number, r = 0) {
      add(m, new T.BoxGeometry(w, h, d).rotateZ(r), a, y, b)
    }
    // Cross sections sweep longitudinally from the rear bumper to the nose.
    function shell(m: T.Material, rings: number[][]) {
      const pts: number[] = []
      let last: number[][] = []
      for (const [b, w, low, high] of rings) {
        const h = high - low
        const ring = [
          [0, low],
          [w * 0.89, low],
          [w * 0.98, low + h * 0.14],
          [w, low + h * 0.62],
          [w * 0.96, low + h * 0.87],
          [w * 0.84, high - 0.025],
          [w * 0.56, high],
          [0, high + 0.016],
        ]
        ring.push(
          ...ring
            .slice(1, -1)
            .reverse()
            .map(([a, y]) => [-a, y]),
        )
        const curr = ring.map(([a, y]) => [a, y, b])
        if (last.length)
          for (let i = 0; i < curr.length; i++) {
            const n = (i + 1) % curr.length
            pts.push(...last[i], ...last[n], ...curr[n], ...curr[n], ...curr[i], ...last[i])
          }
        last = curr
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
      g.computeVertexNormals()
      add(m, g)
    }
    shell(body, [
      [-2.28, 0.02, 0.56, 0.61],
      [-2.27, 0.76, 0.27, 0.86],
      [-2.12, 0.91, 0.21, 0.95],
      [-1.56, 0.966, 0.18, 0.97],
      [-0.55, 0.93, 0.16, 0.89],
      [0.78, 0.93, 0.16, 0.84],
      [1.52, 0.965, 0.18, 0.835],
      [2.05, 0.89, 0.19, 0.73],
      [2.29, 0.73, 0.27, 0.62],
      [2.3, 0.01, 0.39, 0.44],
    ])
    shell(glass, [
      [-1.69, 0.77, 0.83, 0.88],
      [-0.85, 0.846, 0.76, 1.35],
      [-0.42, 0.86, 0.78, 1.408],
      [0.42, 0.857, 0.76, 1.35],
      [1.24, 0.809, 0.72, 0.789],
    ])
    shell(body, [
      [-0.98, 0.6, 1.22, 1.29],
      [-0.67, 0.71, 1.31, 1.411],
      [-0.22, 0.723, 1.36, 1.445],
      [0.4, 0.69, 1.31, 1.388],
      [0.56, 0.6, 1.24, 1.298],
    ])
    bar(trim, 0, 0.69, -2.279, 1.58, 0.175, 0.038)
    bar(plate, 0, 0.455, -2.289, 0.47, 0.137, 0.028)
    bar(trim, 0, 0.42, 2.29, 1.29, 0.156, 0.027)
    bar(red, 0, 0.71, -2.31, 1.55, 0.019, 0.013)
    for (const s of [-1, 1]) {
      bar(red, s * 0.597, 0.733, -2.31, 0.427, 0.043, 0.039)
      bar(head, s * 0.61, 0.615, 2.263, 0.394, 0.064, 0.061)
      bar(trim, s * 0.856, 1.077, -0.21, 0.037, 0.533, 0.102, -s * 0.183)
      bar(trim, s * 0.968, 0.967, 0.738, 0.22, 0.078, 0.143)
      bar(rim, s * 0.93, 0.752, 0.018, 0.025, 0.034, 0.19)
      bar(trim, s * 0.9, 0.225, 0, 0.064, 0.092, 2.21)
      for (const k of [-1, 1]) {
        const wheel = (r: number, w: number) => new T.CylinderGeometry(r, r, w, 32).rotateZ(Math.PI / 2)
        add(tire, wheel(0.359, 0.27), s * 0.883, 0.36, k * 1.5)
        add(trim, wheel(0.269, 0.025), s * 1.015, 0.36, k * 1.5)
        add(rim, new T.TorusGeometry(0.24, 0.02, 6, 32).rotateY(Math.PI / 2), s * 1.034, 0.36, k * 1.5)
        for (let j = 0; j < 6; j++)
          add(
            rim,
            new T.BoxGeometry(0.022, 0.045, 0.48).rotateX((j * Math.PI) / 6),
            s * 1.042,
            0.36,
            k * 1.5,
          )
      }
    }
  }
  for (const [m, gs] of groups) {
    m.side = T.DoubleSide
    scene.add(new T.Mesh(mergeGeometries(gs), m))
  }
}
