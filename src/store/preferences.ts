export type Preferences = {
  clock: '12' | '24'
  zone: string
  study: number
  short: number
  long: number
}

export const defaults: Preferences = { clock: '12', zone: '', study: 15, short: 5, long: 15 }
const key = 'idt:preferences-v1'

export function readPreferences(): Preferences {
  try {
    const saved = { ...defaults, ...JSON.parse(localStorage.getItem(key) || '{}') }
    new Intl.DateTimeFormat('en-US', { timeZone: saved.zone || undefined })
    for (const k of ['study', 'short', 'long'] as const) {
      if (!Number.isInteger(saved[k]) || saved[k] < 1 || saved[k] > 180) saved[k] = defaults[k]
    }
    return saved
  } catch {
    return { ...defaults }
  }
}

let current = readPreferences()

export function savePreferences(next: Preferences) {
  localStorage.setItem(key, JSON.stringify(next))
  current = next
}

export function zone() {
  return current.zone || Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function dayInZone(date: Date) {
  return date.toLocaleDateString('sv-SE', { timeZone: zone() })
}

export function timeInZone(date: Date) {
  return date.toLocaleTimeString('en-GB', {
    timeZone: zone(), hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
  })
}

export function clockText(value: string, clock = current.clock) {
  if (!value || clock === '24') return value
  const [h, m] = value.split(':')
  return (Number(h) % 12 || 12) + ':' + m + (Number(h) < 12 ? ' am' : ' pm')
}

export function sessionLabel(at: number) {
  return new Date(at).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    hourCycle: current.clock === '12' ? 'h12' : 'h23', timeZone: zone(),
  })
}