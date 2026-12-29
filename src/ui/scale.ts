export const STEPS = [0.1, 0.25, 0.5, 0.75]
export const STEP_LABELS = ['Under 10%', '10 to 25%', '25 to 50%', '50 to 75%', 'Over 75%']

export const level = (p: number | undefined) => (p === undefined ? 'x' : STEPS.filter((s) => p >= s).length)

/** Rounded to 5%, because the model is not more precise than that. */
export function chance(p: number): string {
  if (p < 0.05) return 'Under 5%'
  if (p > 0.95) return 'Over 95%'
  return `${Math.round(p * 20) * 5}%`
}
