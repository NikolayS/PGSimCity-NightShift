// Shared by the elevated railway, its passing cars and their sound.
export const railZ = -159
export const trainPhase = (seconds: number) => seconds * 0.187
export const carriageX = (seconds: number) => Math.sin(trainPhase(seconds)) * 88
