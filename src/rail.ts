// Shared by the elevated railway, its passing cars and their sound.
export const railZ = -159
export const trainPhase = (seconds: number) => seconds * 0.187
export const carriageX = (seconds: number) => Math.sin(trainPhase(seconds)) * 88

// A night express comes to rest with its last two coaches at Gate 03.
// Keep the tail within the existing 245 m viaduct even if a reader stays
// on the explainer. Once the train has cleared, hold the platform view.
export function departure(seconds: number) {
  const motion = Math.min(6, Math.max(0, seconds - 1.85))
  const gate = Math.min(1, Math.max(0, (seconds - 0.16) / 0.83))
  return {
    x: -17.6 - 1.8 * motion * motion,
    open: gate * gate * (3 - 2 * gate),
    status:
      seconds < 1
        ? 'Gates opening'
        : seconds < 1.85
          ? 'Cleared to leave'
          : seconds < 5.2
            ? 'Departing'
            : 'Departed',
  }
}
