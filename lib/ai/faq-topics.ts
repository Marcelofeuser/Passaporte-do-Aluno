const TOPICS = ['calendario', 'biblioteca', 'boletim', 'portaria', 'matricula'] as const
export type FaqTopic = (typeof TOPICS)[number]

export function isFaqTopic(v: unknown): v is FaqTopic {
  return typeof v === 'string' && (TOPICS as readonly string[]).includes(v)
}

export const FAQ_TOPICS: { id: FaqTopic; label: string }[] = [
  { id: 'calendario', label: 'Calendário e eventos' },
  { id: 'boletim', label: 'Notas e frequência' },
  { id: 'biblioteca', label: 'Biblioteca' },
  { id: 'portaria', label: 'Entradas e saídas' },
  { id: 'matricula', label: 'Matrícula' },
]
