export const EVENT_KINDS = ['EVENT', 'EXAM', 'ASSIGNMENT'] as const
export type EventKind = (typeof EVENT_KINDS)[number]

export const EVENT_KIND_LABEL: Record<EventKind, string> = {
  EVENT: 'Evento',
  EXAM: 'Prova',
  ASSIGNMENT: 'Trabalho',
}
