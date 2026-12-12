import postgres from './marks/postgres.png'
import prometheus from './marks/prometheus.svg'
import postgis from './marks/postgis.png'

// Same local artwork for the two-sided consoles, arcades and city telemetry.
export const logos = { postgres, prometheus, postgis }
export type Logo = keyof typeof logos
const images = new Map<Logo, HTMLImageElement>()
export async function loadMarks() {
  await Promise.all(
    (Object.keys(logos) as Logo[]).map(async (name) => {
      const image = new Image()
      image.src = logos[name]
      try {
        await image.decode()
        images.set(name, image)
      } catch {
        /* Keep the city usable if artwork is unavailable. */
      }
    }),
  )
}
export function mark(
  ctx: CanvasRenderingContext2D,
  name: Logo,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const image = images.get(name)
  if (!image) return
  const ratio = name === 'prometheus' ? 438.62 / 432.87 : image.naturalWidth / image.naturalHeight
  const width = Math.min(w, h * ratio),
    height = width / ratio
  ctx.drawImage(image, x + (w - width) / 2, y + (h - height) / 2, width, height)
}
