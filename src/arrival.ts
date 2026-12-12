// Offline trajectory, in frames relative to the score's origin at 24 fps.
export function approachPath(planUp: readonly [number, number]) {
  function plan(u: number) {
    const [x, z] = planUp,
      tip = 0.1 + 0.135 * u,
      h = 1120 - 69 * u
    return [
      -46.88 - x * tip * (258 + h),
      h,
      -62.63 - z * tip * (258 + h),
      Math.atan2(-x, -z),
      -Math.atan2(1, tip),
      64,
      0,
      -335,
    ]
  }

  // [frame, eye x/y/z, unwrapped yaw, pitch, vertical FOV, bank, horizontal film offset].
  // Keep the centre of the actual approach lane clear of arcade roofs and the rail deck.
  // Interpolating angles avoids a sudden turn when the focus distance falls to two metres.
  const keys = [
    [-144, ...plan(0)],
    [-112, ...plan(2 / 3)],
    [-89, -222, 730, -388, -2.615, -1.104, 61, 0.033, -171],
    [-72, -257, 395, -393, -2.513, -0.781, 54, 0.018, -29],
    [-60, -250, 285, -365, Math.atan2(-245, -320), Math.atan2(-291, Math.hypot(245, 320)), 52, 0, 0],
    [-49, -236, 271, -350, -2.491, -0.625, 51, -0.006, 0],
    [-29, -205, 249, -320, -2.498, -0.643, 49, -0.012, 0],
    [-18, -171, 220, -290, -2.524, -0.69, 49, -0.02, 0],
    [-5, -90, 157, -250, -2.515, -0.793, 54, -0.042, 0],
    [8, -20, 88, -217, -2.824, -0.929, 63, -0.063, 0],
    [17, -3, 45, -199, -3.065, -0.83, 69, -0.031, 0],
    [24, -1, 20, -185, -3.102, -0.548, 74, 0.012, 0],
    [31, 0.04, 6, -175, -3.109, -0.176, 73, 0.035, 0],
    [37, 0.25, 2.18, -167, -3.088, 0.016, 68, 0.03, 0],
    [45, 0.9, 1.54, -158, -3.104, 0.037, 57, 0.025, 0],
    [52, 1.64, 1.42, -152.97, -3.227, 0.034, 44, 0.021, 0],
    [
      60,
      1.88,
      1.4,
      -151.58,
      Math.atan2(0.46, -2.58) - Math.PI * 2,
      Math.atan2(0.08, Math.hypot(0.46, 2.58)),
      36,
      0.018,
      0,
    ],
  ]
  // Shape-preserving cubic Hermite spline. Harmonic-mean tangents are continuous
  // at unevenly spaced keys and stop overshoot on either side of a turn.
  const slopes = keys.map((key, i) =>
    key.map((v, j) => {
      const a = keys[i - 1],
        b = keys[i + 1]
      if (!b) return 0
      const right = (b[j] - v) / (b[0] - key[0])
      if (!a) return right
      const left = (v - a[j]) / (key[0] - a[0])
      if (left * right <= 0) return 0
      const w = (b[0] - key[0]) / (b[0] - a[0])
      return 3 / ((1 + w) / left + (2 - w) / right)
    }),
  )
  return function arrival(frame: number) {
    if (frame < keys[0][0] || frame > keys[keys.length - 1][0]) throw Error('Outside approach')
    const i = keys.findIndex((k, j) => j > 0 && frame <= k[0]) - 1
    const a = keys[i],
      b = keys[i + 1],
      h = b[0] - a[0],
      u = (frame - a[0]) / h,
      fade = u * u * (3 - 2 * u)
    return a
      .map(
        (v, j) => v + (b[j] - v) * fade + h * u * (1 - u) * ((1 - u) * slopes[i][j] - u * slopes[i + 1][j]),
      )
      .slice(1)
  }
}
