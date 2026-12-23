import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import star from '../../assets/decor/star.png'
import camera from '../../assets/decor/camera.png'
import cat from '../../assets/cat/suspicious - Copy.png'
import party from '../../assets/cat/party-green.png'
import Ipod from './ipod'
import './study.css'
import './pomodoro.css'

type PipWindow = Window & {
  documentPictureInPicture?: {
    requestWindow: (options: { width: number; height: number }) => Promise<Window>
  }
}

const studyMinutes = 15
const shortMinutes = 5
const longMinutes = 15
const minute = 60000
const key = 'idt:pomodoro-v1'

type Timer = {
  stage: 'study' | 'short break' | 'long break'
  end: number
  remaining: number
  sessions: number[]
  notice?: 'study' | 'break'
  until?: number
}

function fresh(): Timer {
  return {
    stage: 'study',
    end: 0,
    remaining: studyMinutes * minute,
    sessions: [],
  }
}

function update(timer: Timer, now: number): Timer {
  if (!timer.end || now < timer.end) {
    if (timer.notice === 'study' && now >= (timer.until ?? 0)) {
      return { ...timer, notice: undefined }
    }
    return timer
  }

  if (timer.stage !== 'study') {
    return { ...timer, stage: 'study', end: 0, notice: 'break' }
  }

  const sessions = [timer.end, ...timer.sessions]
  const long = sessions.length % 4 === 0
  const end = timer.end + (long ? longMinutes : shortMinutes) * minute

  return {
    sessions,
    notice: now >= end ? 'break' : 'study',
    until: now + 6000,
    remaining: studyMinutes * minute,
    stage: now >= end ? 'study' : long ? 'long break' : 'short break',
    end: now >= end ? 0 : end,
  }
}

function load(): Timer {
  try {
    const saved = localStorage.getItem(key)
    if (saved) return update(JSON.parse(saved), Date.now())
  } catch {
    return fresh()
  }
  return fresh()
}

export default function Study({ onHome }: { onHome: () => void }) {
  const [timer, setTimer] = useState(load)
  const [now, setNow] = useState(Date.now)
  const warning = useRef<HTMLParagraphElement>(null)
  const popup = useRef<HTMLDialogElement>(null)

  const [mini, setMini] = useState<Window | null>(null)
  const [message, setMessage] = useState('')

  const audio = useRef<AudioContext | null>(null)
  const [sound, setSound] = useState(() => {
    try { return localStorage.getItem('idt:chime') !== 'off' }
    catch { return true }
  })

  function unlock(enabled = sound) {
    if (!enabled) return
    try {
      const ctx = audio.current ??= new AudioContext()
      if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    } catch {
      setMessage('sound unavailable in this browser')
    }
  }

  function ring(study: boolean) {
    const ctx = audio.current
    if (!ctx) return
    const notes = study ? [523, 659, 784, 1047] : [784, 659, 880]
    notes.forEach((hz, index) => {
      const note = ctx.createOscillator()
      const volume = ctx.createGain()
      const start = ctx.currentTime + index * .16
      note.frequency.value = hz
      volume.gain.setValueAtTime(0, start)
      volume.gain.linearRampToValueAtTime(.085, start + .018)
      volume.gain.exponentialRampToValueAtTime(.0001, start + .86)
      note.connect(volume).connect(ctx.destination)
      note.start(start)
      note.stop(start + .9)
    })
  }

  function changeSound() {
    const enabled = !sound
    setSound(enabled)
    if (enabled) {
      unlock(true)
      ring(true)
    }
    try { localStorage.setItem('idt:chime', enabled ? 'on' : 'off') }
    catch { setMessage('sound preference only saved for this visit') }
  }

  const lastNotice = useRef(timer.notice)
  useEffect(() => {
    if (timer.notice && timer.notice !== lastNotice.current && sound) {
      ring(timer.notice === 'study')
    }
    lastNotice.current = timer.notice
  }, [timer.notice, sound])

  useEffect(() => () => {
    void audio.current?.close()
    audio.current = null
  }, [])

  async function floatTimer() {
    unlock()
    const api = (window as PipWindow).documentPictureInPicture
    if (!api) {
      setMessage('try desktop Chrome on localhost or HTTPS')
      return
    }

    try {
      const win = await api.requestWindow({ width: 320, height: 190 })
      if (!popup.current) {
        win.close()
        return
      }

      win.document.title = 'in due time'
      const base = win.document.createElement('base')
      base.href = document.baseURI
      win.document.head.append(base)

      document.querySelectorAll('style, link[rel="stylesheet"]').forEach(node => {
        win.document.head.append(node.cloneNode(true))
      })

      win.addEventListener('pagehide', () => setMini(null), { once: true })
      setMessage('')
      setMini(win)
    } catch {
      setMessage('couldn’t open mini timer · check Chrome permissions')
    }
  }

  useEffect(() => {
    return () => mini?.close()
  }, [mini])

  const breakFinished = timer.notice === 'break'
  const resting = timer.stage !== 'study'
  const running = timer.end > 0
  const paused = !running && timer.remaining < studyMinutes * minute
  const left = running ? Math.max(0, timer.end - now) : timer.remaining
  const seconds = Math.ceil(left / 1000)
  const minutesText = String(Math.floor(seconds / 60)).padStart(2, '0')
  const secondsText = String(seconds % 60).padStart(2, '0')
  const time = minutesText + ':' + secondsText

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(timer))
    } catch {
      if (warning.current) warning.current.hidden = false
    }
  }, [timer])

  useEffect(() => {
    if (!running) return

    function tick() {
      const current = Date.now()
      setNow(current)
      setTimer(previous => update(previous, current))
    }

    const host = mini ?? window
    const id = host.setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)

    return () => {
      host.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [running, mini])

  useEffect(() => {
    if ((resting || breakFinished) && !mini) popup.current?.showModal()
    else popup.current?.close()
  }, [resting, mini, breakFinished])

  useEffect(() => {
    const original = document.title
    if (running) document.title = time + ' · ' + timer.stage
    return () => {
      document.title = original
    }
  }, [running, time, timer.stage])

  function toggle() {
    unlock()
    const current = Date.now()
    setNow(current)
    setTimer(previous => {
      const t = update(previous, current)
      if (t.stage !== 'study') return t
      return t.end
        ? { ...t, remaining: t.end - current, end: 0 }
        : { ...t, notice: undefined, end: current + t.remaining }
    })
  }

  function takeBreak() {
    unlock()
    const current = Date.now()
    setNow(current)
    setTimer(previous => {
      const t = update(previous, current)
      if (t.stage !== 'study') return t
      return {
        ...t,
        notice: undefined,
        stage: 'short break',
        remaining: t.end ? t.end - current : t.remaining,
        end: current + shortMinutes * minute,
      }
    })
  }

  function endBreak() {
    setTimer(t => ({ ...t, stage: 'study', end: 0, notice: undefined }))
  }

  function dismiss() {
    setTimer(t => ({ ...t, notice: undefined }))
  }

  const celebration = (
    <section className="timer-finish" role="status">
      <img src={party} alt="" />
      <h2 id="finish-title">{resting ? 'you did it!' : 'break’s over!'}</h2>
      <p>{resting ? timer.stage + ' · ' + time : paused ? 'ready to resume?' : 'ready for another round?'}</p>
      <footer>
        <button onClick={resting ? dismiss : toggle}>
          {resting ? 'show timer' : paused ? 'resume' : 'start studying!'}
        </button>
        {resting ? <button onClick={endBreak}>end break</button> :
          <button onClick={dismiss}>later</button>}
      </footer>
    </section>
  )

  const clock = (
    <div className="break-clock" role="timer" aria-label={time}>
      <span>
        <img src={party} alt="" />
        {minutesText}
        <small>minutes</small>
      </span>
      :
      <span>
        {secondsText}
        <small>seconds</small>
      </span>
    </div>
  )

  return (
    <main className="study">
      <header>
        <h1>study time!</h1>
        <p>dont leave or else</p>
      </header>

      <section className="course-box">
        what studying
        <button disabled>edit courses</button>
      </section>

      <figure>
        <img src={camera} alt="Camera with Nyota charm" />
        <figcaption>face detected</figcaption>
        <button onClick={toggle} disabled={resting}>
          {resting ? 'on break' : running ? 'pause' : paused ? 'resume' : 'start studying!'}
        </button>
      </figure>

      <div className="star">
        <img src={star} alt="" />
        95%
      </div>

      <img className="study-cat" src={cat} alt="" />

      <section className="pomodoro">
        <h2>pomodoro</h2>
        <strong role="timer">{time}</strong>
        <div>
          <span aria-live="polite">{paused ? 'paused' : timer.stage}</span>
          <button disabled={resting || (!running && !paused)} onClick={takeBreak}>
            force break
          </button>
          <button onClick={mini ? () => mini.close() : floatTimer}>
            {mini ? 'dock' : 'recess'}
          </button>
        </div>
      </section>

      <Ipod />

      <section className="history">
        <h2>past study seshs <button className="chime" aria-pressed={sound} onClick={changeSound}>
          sound {sound ? 'on' : 'off'}
        </button></h2>
        {message && <p role="alert">{message}</p>}
        <p hidden ref={warning}>couldn’t save timer progress</p>
        {timer.sessions.map(end => (
          <p key={end}>
            {new Date(end).toLocaleString([], {
              month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
            })} · {studyMinutes} min
          </p>
        ))}
      </section>

      <button className="study-home" onClick={onHome}>home</button>

      <dialog className="break-card" ref={popup} aria-labelledby={timer.notice ? 'finish-title' : 'break-title'}
        onCancel={() => { if (breakFinished) dismiss() }}>
        {timer.notice ? celebration : <>
        <h2 id="break-title">time left in break</h2>
        <p>{timer.stage}</p>
        {clock}
        {message && <p role="alert">{message}</p>}
        <button onClick={floatTimer}>recess</button>
        <button onClick={() => popup.current?.close()}>minimize</button>
        <button onClick={endBreak}>end break</button>
        </>}
      </dialog>
      {mini && createPortal(
        <main className="mini-clock">
          {timer.notice ? celebration : <>
          <h2>{resting ? 'time left in break' : paused ? 'paused' : 'study time!'}</h2>
          {clock}
          <footer>
            <button onClick={resting ? endBreak : toggle}>
              {resting ? 'end break' : running ? 'pause' : paused ? 'resume' : 'start studying!'}
            </button>
            <button onClick={() => mini.close()}>dock</button>
          </footer>
          </>}
        </main>,
        mini.document.body
      )}
    </main>
  )
}
