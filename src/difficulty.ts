export const levels = {
  easy: 'Unlimited tries · No penalties',
  medium: 'Guided opening · Limited chances',
  hard: 'Extra incidents · 1–2 chances · Timed consoles',
} as const
export type Difficulty = keyof typeof levels
export const difficultyFrom = (params: URLSearchParams): Difficulty => {
  const level = params.get('difficulty')
  return level === 'easy' || level === 'hard' ? level : 'medium'
}
export const levelName = (level: Difficulty) => level[0].toUpperCase() + level.slice(1)
export function levelPicker(host: HTMLElement, level: Difficulty, change: (level: Difficulty) => void) {
  const choices = Object.keys(levels) as Difficulty[]
  host.innerHTML =
    '<div role="group" aria-label="Difficulty"><small>Difficulty</small>' +
    choices.map((v) => '<button data-level="' + v + '">' + levelName(v) + '</button>').join('') +
    '</div><span aria-live="polite"></span>'
  const buttons = host.querySelectorAll<HTMLButtonElement>('button')
  function show(selected: Difficulty) {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === selected)))
    host.querySelector('span')!.textContent = levels[selected]
  }
  buttons.forEach(
    (b, i) =>
      (b.onclick = () => {
        show(choices[i])
        change(choices[i])
      }),
  )
  show(level)
}
