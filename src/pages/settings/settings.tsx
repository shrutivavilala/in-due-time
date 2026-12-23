import { useEffect, useState } from 'react'
import { defaults, readPreferences, savePreferences, clockText, timeInZone } from '../../store/preferences'
import { useGoogleCalendar } from '../almanac/gcal'
import { getToday } from '../../store/planner'
import './settings.css'

const zones = [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])]
const lengths = [
  ['long', 'long break'],
  ['short', 'short break'],
  ['study', 'study'],
] as const

function Plugins({ onCalendar }: { onCalendar: () => void }) {
  const today = getToday()
  const next = new Date(today + 'T00:00:00Z')
  next.setUTCDate(next.getUTCDate() + 1)
  const tomorrow = next.toISOString().slice(0, 10)
  const google = useGoogleCalendar(today, tomorrow, today, tomorrow)
  const unavailable = !google.ready || !import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()

  return (
    <section className="prefs-plugins">
      <h2>plug-ins</h2>
      <div className="prefs-service">
        <div className="prefs-icon" aria-hidden="true">{Number(today.slice(-2))}</div>
        <div>
          <h3>google calendar</h3>
          <p role="status">{google.status || (google.connected
            ? 'connected · read only' : 'disconnected')}</p>
        </div>
      </div>
      <p> only works if u have imsa email lol  </p>
      <div className="prefs-actions">
        {google.connected ? <>
          <button onClick={onCalendar}>open almanac</button>
          <button onClick={google.refresh}>refresh</button>
          <button onClick={google.disconnect}>disconnect</button>
        </> : <button disabled={unavailable} onClick={google.connect}>connect google calendar</button>}
      </div>
    </section>
  )
}

export default function Settings({ onHome, onCalendar }: {
  onHome: () => void
  onCalendar: () => void
}) {
  const [prefs, setPrefs] = useState(readPreferences)
  const [now, setNow] = useState(() => new Date())
  const [status, setStatus] = useState('')
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 10000)
    return () => clearInterval(tick)
  }, [])

  function change(next: typeof prefs) {
    try {
      savePreferences(next)
      setPrefs(next)
      setStatus('saved!')
    } catch {
      setStatus('couldn’t save settings')
    }
  }

  return (
    <main className="preferences">
      <header>
        <h1>settings</h1>
        <span role="status">{status}</span>
      </header>
      <div className="prefs-grid">
        <section>
          <h2>general</h2>
          <div className="prefs-row">
            <span>clock · {clockText(timeInZone(now), prefs.clock)}</span>
            <div>
              {(['12', '24'] as const).map(clock =>
                <button key={clock} aria-pressed={prefs.clock === clock}
                  onClick={() => change({ ...prefs, clock })}>{clock} hr</button>)}
            </div>
          </div>
          <label className="prefs-row">time zone
            <select value={prefs.zone} onChange={e => change({ ...prefs, zone: e.target.value })}>
              <option value="">device time</option>
              {zones.map(z => <option value={z} key={z}>{z.replaceAll('_', ' ')}</option>)}
            </select>
          </label>
        </section>
        <section>
          <h2>pomodoro</h2>
          {lengths.map(([key, label]) =>
            <label className="prefs-row" key={key}>{label}
              <span>
                <select aria-label={label + ' minutes'} value={prefs[key]}
                  onChange={e => change({ ...prefs, [key]: Number(e.target.value) })}>
                  {Array.from({ length: 180 }, (_, i) => <option key={i}>{i + 1}</option>)}
                </select> min
              </span>
            </label>)}
        </section>
        <Plugins onCalendar={onCalendar} />
      </div>
      <button className="prefs-reset" onClick={() => change({ ...defaults })}>reset clock &amp; timer</button>
      <button className="prefs-home" onClick={onHome}>home</button>
    </main>
  )
}