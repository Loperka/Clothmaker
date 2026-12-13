import { z } from 'zod'

export const expressions = ['neutral', 'joy', 'anger', 'sadness', 'fear', 'surprise'] as const
export type Expression = (typeof expressions)[number]
export const labels: Record<Expression, string> = {
  neutral: 'Нейтральное',
  joy: 'Радость',
  anger: 'Злость',
  sadness: 'Грусть',
  fear: 'Страх',
  surprise: 'Удивление',
}
export const imageRef = z.strictObject({
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  mime: z.enum(['image/png', 'image/webp']),
})
export const nameLimit = 80
export const textLimit = 1200
const note = z.string().max(textLimit)
export const characterSchema = z.strictObject({
  firstName: z.string().max(nameLimit),
  familyName: z.string().max(nameLimit),
  notes: note,
  appearance: note,
  traits: note,
  motivation: note,
  fear: note,
  stress: note,
  contradiction: note,
  portraits: z.partialRecord(z.enum(expressions), imageRef),
})
export type Character = z.infer<typeof characterSchema>
export type Description = Exclude<keyof Character, 'firstName' | 'familyName' | 'portraits'>
export const descriptions: Record<Description, string> = {
  notes: 'О персонаже',
  appearance: 'Внешность',
  traits: 'Черты характера',
  motivation: 'Чего хочет',
  fear: 'Чего боится',
  stress: 'Под давлением',
  contradiction: 'Внутреннее противоречие',
}
export function blankCharacter(): Character {
  return {
    firstName: '',
    familyName: '',
    notes: '',
    appearance: '',
    traits: '',
    motivation: '',
    fear: '',
    stress: '',
    contradiction: '',
    portraits: {},
  }
}
export function hasCharacter({ portraits, ...fields }: Character) {
  return Object.keys(portraits).length > 0 || Object.values(fields).some(Boolean)
}
export const fullName = (c: Character) =>
  [c.firstName.trim(), c.familyName.trim()].filter(Boolean).join(' ')
