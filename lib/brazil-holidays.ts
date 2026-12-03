import { localDate } from '@/lib/calendar'

export type BrazilHolidayKind = 'HOLIDAY' | 'OPTIONAL'

export type BrazilHoliday = {
  /** Data no formato ISO YYYY-MM-DD (calendário brasileiro). */
  date: string
  /** Nome oficial do feriado ou ponto facultativo. */
  name: string
  /** HOLIDAY = feriado nacional oficial; OPTIONAL = ponto facultativo nacional. */
  kind: BrazilHolidayKind
  kindLabel: 'Feriado nacional' | 'Ponto facultativo'
  /** Fundamentação legal ou enquadramento oficial (DOU / MGI). */
  legalBasis: string
  /** Indica se a data varia conforme o cálculo da Páscoa. */
  movable: boolean
}

const MS_PER_DAY = 86_400_000

/**
 * Calcula o Domingo de Páscoa (calendário gregoriano) usando o algoritmo de Meeus/Jones/Butcher.
 * Retorna uma data UTC às 12:00 para evitar deslocamentos de fuso horário.
 */
export function getEasterDate(year: number): Date {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31) // 3 = março, 4 = abril
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
}

function pad2(value: number) {
  return String(value).padStart(2, '0')
}

function formatUtcIso(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

function shiftIsoFromUtc(base: Date, days: number): string {
  return formatUtcIso(new Date(base.getTime() + days * MS_PER_DAY))
}

/**
 * Converte uma data ISO YYYY-MM-DD para meio-dia em America/Sao_Paulo (-03:00),
 * garantindo que o dia civil nunca mude ao formatar em servidores UTC ou BRT.
 */
export function holidayNoonDate(isoDay: string): Date {
  return new Date(`${isoDay}T12:00:00-03:00`)
}

/** Formata uma data ISO YYYY-MM-DD com dia da semana e data completa em pt-BR. */
export function formatHolidayDate(isoDay: string): { date: string; weekday: string } {
  const d = holidayNoonDate(isoDay)
  return {
    date: new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(d),
    weekday: new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'America/Sao_Paulo' }).format(d),
  }
}

/**
 * Retorna os feriados nacionais oficiais do Brasil para o ano informado
 * (e, opcionalmente, os pontos facultativos nacionais tradicionais do calendário escolar).
 */
export function getBrazilHolidays(
  year: number,
  options: { includeOptional?: boolean } = {},
): BrazilHoliday[] {
  const easter = getEasterDate(year)
  const holidays: BrazilHoliday[] = [
    {
      date: `${year}-01-01`,
      name: 'Confraternização Universal',
      kind: 'HOLIDAY',
      kindLabel: 'Feriado nacional',
      legalBasis: 'Lei nº 662/1949',
      movable: false,
    },
    {
      date: shiftIsoFromUtc(easter, -2),
      name: 'Sexta-feira Santa (Paixão de Cristo)',
      kind: 'HOLIDAY',
      kindLabel: 'Feriado nacional',
      legalBasis: 'Lei nº 9.093/1995',
      movable: true,
    },
    {
      date: `${year}-04-21`,
      name: 'Tiradentes',
      kind: 'HOLIDAY',
      kindLabel: 'Feriado nacional',
      legalBasis: 'Lei nº 662/1949',
      movable: false,
    },
    {
      date: `${year}-05-01`,
      name: 'Dia Mundial do Trabalho',
      kind: 'HOLIDAY',
      kindLabel: 'Feriado nacional',
      legalBasis: 'Lei nº 662/1949',
      movable: false,
    },
    {
      date: `${year}-09-07`,
      name: 'Independência do Brasil',
      kind: 'HOLIDAY',
      kindLabel: 'Feriado nacional',
      legalBasis: 'Lei nº 662/1949',
      movable: false,
    },
    {
      date: `${year}-10-12`,
      name: 'Nossa Senhora Aparecida',
      kind: 'HOLIDAY',
      kindLabel: 'Feriado nacional',
      legalBasis: 'Lei nº 6.802/1980',
      movable: false,
    },
    {
      date: `${year}-11-02`,
      name: 'Finados',
      kind: 'HOLIDAY',
      kindLabel: 'Feriado nacional',
      legalBasis: 'Lei nº 10.607/2002',
      movable: false,
    },
    {
      date: `${year}-11-15`,
      name: 'Proclamação da República',
      kind: 'HOLIDAY',
      kindLabel: 'Feriado nacional',
      legalBasis: 'Lei nº 662/1949',
      movable: false,
    },
    {
      date: `${year}-12-25`,
      name: 'Natal',
      kind: 'HOLIDAY',
      kindLabel: 'Feriado nacional',
      legalBasis: 'Lei nº 662/1949',
      movable: false,
    },
  ]

  // Feriado nacional oficial a partir de 2024 (Lei nº 14.759/2023).
  if (year >= 2024) {
    holidays.push({
      date: `${year}-11-20`,
      name: 'Dia Nacional de Zumbi e da Consciência Negra',
      kind: 'HOLIDAY',
      kindLabel: 'Feriado nacional',
      legalBasis: 'Lei nº 14.759/2023',
      movable: false,
    })
  }

  if (options.includeOptional) {
    holidays.push(
      {
        date: shiftIsoFromUtc(easter, -48),
        name: 'Carnaval (Segunda-feira)',
        kind: 'OPTIONAL',
        kindLabel: 'Ponto facultativo',
        legalBasis: 'Ponto facultativo nacional (MGI/DOU)',
        movable: true,
      },
      {
        date: shiftIsoFromUtc(easter, -47),
        name: 'Carnaval (Terça-feira)',
        kind: 'OPTIONAL',
        kindLabel: 'Ponto facultativo',
        legalBasis: 'Ponto facultativo nacional (MGI/DOU)',
        movable: true,
      },
      {
        date: shiftIsoFromUtc(easter, -46),
        name: 'Quarta-feira de Cinzas',
        kind: 'OPTIONAL',
        kindLabel: 'Ponto facultativo',
        legalBasis: 'Ponto facultativo nacional até 14h (MGI/DOU)',
        movable: true,
      },
      {
        date: shiftIsoFromUtc(easter, 60),
        name: 'Corpus Christi',
        kind: 'OPTIONAL',
        kindLabel: 'Ponto facultativo',
        legalBasis: 'Ponto facultativo nacional (MGI/DOU)',
        movable: true,
      },
    )
  }

  return holidays.sort((a, b) => a.date.localeCompare(b.date))
}

function toIsoBoundary(value: Date | string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  return localDate(value)
}

/** Retorna os feriados nacionais brasileiros dentro do intervalo inclusivo [from, to]. */
export function getBrazilHolidaysInRange(
  from: Date | string,
  to: Date | string,
  options: { includeOptional?: boolean } = {},
): BrazilHoliday[] {
  const fromIso = toIsoBoundary(from)
  const toIso = toIsoBoundary(to)
  if (fromIso > toIso) return []

  const startYear = Number(fromIso.slice(0, 4))
  const endYear = Number(toIso.slice(0, 4))
  const results: BrazilHoliday[] = []
  for (let year = startYear; year <= endYear; year++) {
    for (const holiday of getBrazilHolidays(year, options)) {
      if (holiday.date >= fromIso && holiday.date <= toIso) {
        results.push(holiday)
      }
    }
  }
  return results
}

/** Verifica se uma data ISO YYYY-MM-DD corresponde a um feriado oficial brasileiro. */
export function findBrazilHoliday(
  isoDay: string,
  options: { includeOptional?: boolean } = {},
): BrazilHoliday | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDay)) return null
  const year = Number(isoDay.slice(0, 4))
  return getBrazilHolidays(year, options).find((h) => h.date === isoDay) ?? null
}
