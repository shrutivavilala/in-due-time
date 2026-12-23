import { dayInZone, timeInZone, zone } from '../../store/preferences'
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { CalendarEvent } from '../../store/planner'

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
const scope = 'https://www.googleapis.com/auth/calendar.events.owned.readonly'
const source = 'https://accounts.google.com/gsi/client'
type Reply = { access_token?: string; expires_in: number; scope?: string; error?: string }
type OAuth = {
  initTokenClient(options: {
    client_id: string
    scope: string
    include_granted_scopes: boolean
    callback: (reply: Reply) => void
    error_callback: () => void
  }): { requestAccessToken(): void }
}
type GoogleEvent = {
  id: string
  status: string
  summary?: string
  htmlLink?: string
  start: { date?: string; dateTime?: string }
  end: { date?: string; dateTime?: string }
}
export type Remote = CalendarEvent & { googleUrl: string; originalId: string }
const oauth = () => (window as Window & {
  google?: { accounts?: { oauth2?: OAuth } }
}).google?.accounts?.oauth2

let token = ''
let expiry = 0
let version = 0
const subscribers = new Set<() => void>()
function subscribe(fn: () => void) {
  subscribers.add(fn)
  return () => { subscribers.delete(fn) }
}
const snapshot = () => token
function endSession() {
  version++
  window.clearTimeout(expiry)
  token = ''
  subscribers.forEach(fn => fn())
}

function offsetDay(day: string, delta: number) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + delta)
  return date.toISOString().slice(0, 10)
}

function expand(e: GoogleEvent, from: string, until: string) {
  const rows: Remote[] = []
  if (e.status === 'cancelled' || !e.start || !e.end) return rows
  const begin = new Date(e.start.dateTime ?? '')
  const end = new Date(e.end.dateTime ?? '')
  if (!e.start.date && (!Number.isFinite(+begin) || !Number.isFinite(+end))) return rows
  const first = e.start.date ?? dayInZone(begin)
  const last = e.end.date ? offsetDay(e.end.date, -1) : dayInZone(new Date(Math.max(+begin, +end - 1)))
  let date = first < from ? from : first
  let googleUrl = 'https://calendar.google.com/'
  if (e.htmlLink && /^https:\/\/(www\.google\.com\/calendar\/|calendar\.google\.com\/)/.test(e.htmlLink)) {
    googleUrl = e.htmlLink
  }
  while (date <= last && date < until) {
    rows.push({
      id: 'gcal:' + e.id + ':' + date, originalId: e.id, googleUrl,
      title: e.summary || 'busy', date, course: '', notes: '', location: '',
      startTime: date === first && e.start.dateTime ? timeInZone(begin) : '',
      endTime: date === last && e.end.dateTime ? timeInZone(end) : '',
    })
    date = offsetDay(date, 1)
  }
  return rows
}

async function readCalendar(access: string, from: string, until: string, signal: AbortSignal) {
  const params = new URLSearchParams({
    timeMin: offsetDay(from, -1) + 'T00:00:00Z',
    timeMax: offsetDay(until, 1) + 'T00:00:00Z',
    timeZone: zone(),
    singleEvents: 'true', orderBy: 'startTime', maxResults: '250',
    fields: 'nextPageToken,items(id,status,summary,htmlLink,start,end)',
  })
  const items: Remote[] = []
  do {
    const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?' + params, {
      headers: { Authorization: 'Bearer ' + access }, signal,
    })
    if (response.status === 401) {
      if (token === access) endSession()
      throw new Error('connect again to see google events')
    }
    if (!response.ok) throw new Error(response.status === 403
      ? 'check calendar API access and permissions' : 'couldn’t load google events. try refresh.')
    const page: { items?: GoogleEvent[]; nextPageToken?: string } = await response.json()
    for (const item of page.items ?? []) items.push(...expand(item, from, until))
    if (!page.nextPageToken) break
    params.set('pageToken', page.nextPageToken)
  } while (!signal.aborted)
  return items
}

export function useGoogleCalendar(from: string, until: string, today: string, horizon: string) {
  const access = useSyncExternalStore(subscribe, snapshot)
  const [ready, setReady] = useState(() => !!oauth())
  const [message, setMessage] = useState('')
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{
    key: string; events: Remote[]; upcoming: Remote[]; error?: string
  }>()
  const key = [from, until, today, horizon, revision, version].join('|')

  useEffect(() => {
    if (!clientId || oauth()) return
    const script = document.createElement('script')
    script.src = source
    script.async = true
    script.onload = () => setReady(!!oauth())
    script.onerror = () => setMessage('google didn’t load. check your connection and reload.')
    document.head.appendChild(script)
    return () => { script.remove() }
  }, [])

  useEffect(() => {
    if (!access) return
    const controller = new AbortController()
    const read = (a: string, b: string) => readCalendar(access, a, b, controller.signal)
    async function load() {
      const combined = from <= horizon && until >= today
      const [visible, next] = combined
        ? [await read(from < today ? from : today, until > horizon ? until : horizon), null]
        : await Promise.all([read(from, until), read(today, horizon)])
      const unique = new Map<string, Remote>()
      for (const row of next ?? visible) {
        if (row.date >= today && row.date < horizon && !unique.has(row.originalId)) {
          unique.set(row.originalId, row)
        }
      }
      if (!controller.signal.aborted) setResult({
        key, events: visible.filter(e => e.date >= from && e.date < until),
        upcoming: [...unique.values()],
      })
    }
    load().catch(error => {
      if (!controller.signal.aborted) setResult({ key, events: [], upcoming: [],
        error: error instanceof TypeError ? 'check your connection and refresh' : error.message })
    })
    return () => controller.abort()
  }, [access, key, from, until, today, horizon])

  function connect() {
    const api = oauth()
    if (!clientId || !api) return
    const attempt = ++version
    setMessage('')
    try {
      api.initTokenClient({
        client_id: clientId, scope, include_granted_scopes: false,
        callback: reply => {
          if (attempt !== version) return
          if (!reply.access_token || !reply.scope?.split(' ').includes(scope)) {
            setMessage('calendar permission wasn’t granted')
            return
          }
          token = reply.access_token
          expiry = window.setTimeout(endSession, Math.max(1, Number(reply.expires_in) - 30) * 1000)
          subscribers.forEach(fn => fn())
        },
        error_callback: () => {
          if (attempt === version) setMessage('allow popups and try connecting again')
        },
      }).requestAccessToken()
    } catch {
      setMessage('check your google client ID and site address')
    }
  }

  const current = access && result?.key === key ? result : undefined
  return {
    connected: !!access, ready, connect,
    refresh: () => setRevision(n => n + 1),
    disconnect: () => { endSession(); setResult(undefined); setMessage('') },
    events: current?.events ?? [], upcoming: current?.upcoming ?? [],
    status: !clientId ? 'add VITE_GOOGLE_CLIENT_ID to .env.local'
      : access ? current ? current.error ?? '' : 'loading…' : message,
  }
}