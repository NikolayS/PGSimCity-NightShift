import type { Flow } from './circuit'

// Keep the eye at the player's current position while aiming at the kiosk.
// These two layouts track the panel breakpoints in launch.css.
export function stationLayout(width: number, height: number) {
  if (width >= 1000 && height >= 600) return 'side'
  if (width < 1000 && height >= 690 && width < height) return 'strip'
  return 'compact'
}

export function stationLens(width: number, height: number, distance: number, panelHeight = height) {
  const strip = stationLayout(width, height) === 'strip'
  const left = Math.max(500, Math.min(width * 0.47, 660)) + width * 0.03
  const visible = strip ? Math.max(height - panelHeight, Math.min(height * 0.21, 198)) : height
  const d = Math.max(0.3, distance)
  // A short results sheet leaves room to show the screen as well as the flight lane.
  const aboveEye = strip ? Math.max(0.03, 0.65 - 1.55 * (visible / height - 0.21)) : 0.03
  const pitch = Math.atan2(aboveEye, d)
  const span = strip
    ? Math.max(5.8, (2.4 * height) / visible, (3.15 * height) / width)
    : Math.max(5.9, (4.6 * height) / (width - left))
  return {
    pitch,
    fov: Math.min(128, (Math.atan2(span / 2, Math.hypot(d, aboveEye)) * 360) / Math.PI),
    offsetX: strip ? 0 : -left / 2,
    offsetY: strip ? (height - visible) / 2 : height * 0.15,
  }
}

export const signalColor: Record<Flow, number> = {
  flow: 0x54ccff,
  wait: 0xff5939,
  offline: 0xff3928,
  retry: 0xffbf43,
  slow: 0xffab30,
  ready: 0x45ffab,
}
