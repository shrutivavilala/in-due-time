import { readPreferences, sessionLabel } from '../../store/preferences'
import { createPortal } from 'react-dom'
import { useCallback, useEffect, useRef, useState } from 'react'
import star from '../../assets/decor/star.png'
import Camera from './camera'
import cat from '../../assets/cat/suspicious - Copy.png'
import party from '../../assets/cat/party-green.png'
import Ipod from './ipod'
import { useCourses } from '../../store/planner'
import './study.css'
import './pomodoro.css'

const clips = import.meta.glob<string>('../../assets/sounds/{study-done,break-done}.{mp3,wav,m4a,ogg}', {
  eager: true,
  query: '?url',
  import: 'default',
})

function sparkle(ctx: BaseAudioContext, study: boolean) {
  const melody = study
    ? [[0, 78], [.14, 81], [.35, 85], [.49, 83], [.7, 81], [.91, 88]]
    : [[0, 76], [.13, 80], [.26, 83], [.52, 80], [.65, 85], [.91, 86]]

  const bus = ctx.createGain()
  const echo = ctx.createDelay()
  const soft = ctx.createGain()
  const start = ctx.currentTime + .02
  echo.delayTime.value = .21
  soft.gain.value = .18
  bus.connect(ctx.destination)
  bus.connect(echo).connect(soft).connect(ctx.destination)

  function note(time: number, pitch: number, level: number, length: number) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const hz = 440 * 2 ** ((pitch - 69) / 12)
    const at = start + time
    osc.frequency.setValueAtTime(hz * 1.026, at)
    osc.frequency.exponentialRampToValueAtTime(hz, at + .035)
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(level, at + .012)
    gain.gain.exponentialRampToValueAtTime(.0001, at + length)
    osc.connect(gain).connect(bus)
    osc.start(at)
    osc.stop(at + length + .01)
  }

  melody.forEach(([time, pitch], index) => {
    note(time, pitch, .115, index === 5 ? 1.2 : .62)
    note(time, pitch + 12, .022, .31)
    note(time + .012, pitch - 12, .044, .56)
  })

  const chord = study ? [50, 57, 61, 66] : [45, 52, 59, 61]
  chord.forEach((pitch, i) => note(i * .035, pitch, .044, 1.65))
}

type PipWindow = Window & {
  documentPictureInPicture?: {
    requestWindow: (options: { width: number; height: number }) => Promise<Window>
  }
}

const legacyMinutes = 15
const minute = 60000
const key = 'idt:pomodoro-v1'

type Timer = {
  stage: 'study' | 'short break' | 'long break'
  end: number
  length: number
  remaining: number
  sessions: number[]
  durations?: Record<number, number>
  completed?: number
  courseId?: string
  credits?: Record<number, { id: string; minutes: number }>
  seen?: number
  checked?: number
  displayScore?: number
  nextDisplay?: number
  scores?: Record<number, number>
  notice?: 'study' | 'break'
  until?: number
}

function fresh(): Timer {
  const length = readPreferences().study
  return {
    stage: 'study',
    end: 0,
    length,
    remaining: length * minute,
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
  const completed = (timer.completed ?? timer.sessions.length) + 1
  const long = completed % 4 === 0
  const prefs = readPreferences()
  const length = prefs.study
  const end = timer.end + (long ? prefs.long : prefs.short) * minute

  return {
    sessions,
    completed,
    durations: { ...timer.durations, [timer.end]: timer.length * 60 },
    courseId: timer.courseId,
    credits: timer.courseId ? {
      ...timer.credits,
      [timer.end]: { id: timer.courseId, minutes: timer.length },
    } : timer.credits,
    scores: timer.checked ? {
      ...timer.scores,
      [timer.end]: Math.round(100 * (timer.seen ?? 0) / timer.checked),
    } : timer.scores,
    notice: now >= end ? 'break' : 'study',
    until: now + 6000,
    length,
    remaining: length * minute,
    stage: now >= end ? 'study' : long ? 'long break' : 'short break',
    end: now >= end ? 0 : end,
  }
}

function duration(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (!m) return s + ' sec'
  return m + ' min' + (s ? ' ' + s + ' sec' : '')
}

function load(): Timer {
  try {
    const saved = localStorage.getItem(key)
    if (saved) {
      const timer: Timer = JSON.parse(saved)
      timer.length ??= legacyMinutes
      if (!(timer.stage === 'study' && timer.end) && timer.remaining === timer.length * minute) {
        timer.length = readPreferences().study
        timer.remaining = timer.length * minute
      }
      return update(timer, Date.now())
    }
  } catch {
    return fresh()
  }
  return fresh()
}

export default function Study({ onHome, onCourses }: { onHome: () => void; onCourses: () => void }) {
  const courses = useCourses()
  const [timer, setTimer] = useState(load)
  const [now, setNow] = useState(Date.now)
  const sample = useCallback((visible: boolean) => {
    const at = Date.now()
    setTimer(t => {
      if (t.stage !== 'study' || at >= t.end) return t
      const seen = (t.seen ?? 0) + Number(visible)
      const checked = (t.checked ?? 0) + 1
      const refresh = checked >= 10 && at >= (t.nextDisplay ?? 0)
      return {
        ...t,
        seen,
        checked,
        displayScore: refresh ? Math.round(100 * seen / checked) : t.displayScore,
        nextDisplay: refresh ? at + 30000 : t.nextDisplay,
      }
    })
  }, [])

  const score = timer.displayScore !== undefined
    ? timer.displayScore + '%'
    : '—'

  const warning = useRef<HTMLParagraphElement>(null)
  const popup = useRef<HTMLDialogElement>(null)

  const [mini, setMini] = useState<Window | null>(null)
  const [message, setMessage] = useState('')

  const audio = useRef<AudioContext | null>(null)
  const [sound, setSound] = useState(() => {
    try { return localStorage.getItem('idt:chime') !== 'off' }
    catch { return true }
  })

  const buffers = useRef(new Map<string, AudioBuffer>())
  const loading = useRef(new Set<string>())

  function unlock(enabled = sound) {
    if (!enabled) return
    try {
      const ctx = audio.current ??= new AudioContext()
      for (const [path, url] of Object.entries(clips)) {
        const id = path.includes('/study-done.') ? 'study' : 'break'
        if (loading.current.has(id)) continue
        loading.current.add(id)
        fetch(url)
          .then(response => response.arrayBuffer())
          .then(bytes => ctx.decodeAudioData(bytes))
          .then(buffer => buffers.current.set(id, buffer))
          .catch(() => {
            loading.current.delete(id)
            setMessage('couldn’t read your clip · using the built-in chime')
          })
      }
      if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    } catch {
      setMessage('sound unavailable in this browser')
    }
  }

  function ring(study: boolean) {
    const ctx = audio.current
    if (!ctx) return
    const clip = buffers.current.get(study ? 'study' : 'break')
    if (!clip) return sparkle(ctx, study)

    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    const start = ctx.currentTime
    const duration = Math.min(clip.duration, 6)
    source.buffer = clip
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(.42, start + Math.min(.03, duration / 3))
    gain.gain.setValueAtTime(.42, start + duration * .8)
    gain.gain.linearRampToValueAtTime(0, start + duration)
    source.connect(gain).connect(ctx.destination)
    source.start(start, 0, duration)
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
  const paused = !running && timer.remaining < timer.length * minute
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

  function finishSession() {
    const at = Date.now()
    setNow(at)
    setTimer(t => {
      if (t.stage === 'study' && t.end && at >= t.end) return update(t, at)
      const remaining = t.stage === 'study' && t.end ? t.end - at : t.remaining
      const seconds = Math.floor((t.length * minute - remaining) / 1000)
      const reset = {
        ...fresh(),
        sessions: t.sessions,
        completed: t.completed ?? t.sessions.length,
        courseId: t.courseId,
        credits: t.credits,
        scores: t.scores,
        durations: t.durations,
      }
      if (seconds < 1) return reset
      return {
        ...reset,
        sessions: [at, ...t.sessions],
        durations: { ...t.durations, [at]: seconds },
        credits: t.courseId ? {
          ...t.credits,
          [at]: { id: t.courseId, minutes: seconds / 60 },
        } : t.credits,
        scores: t.checked ? {
          ...t.scores,
          [at]: Math.round(100 * (t.seen ?? 0) / t.checked),
        } : t.scores,
      }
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
        end: current + readPreferences().short * minute,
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
        <label className="course-picker">
          what studying
          <select
            value={timer.courseId ?? ''}
            aria-label="study course"
            style={{ position: 'relative', zIndex: 1, cursor: 'pointer' }}
            onChange={event => {
              const courseId = event.target.value
              if (courseId === 'add-course') {
                onCourses()
                return
              }
              if (timer.courseId && ((!resting && running) || timer.remaining < timer.length * minute)) {
                if (!window.confirm('u sure')) return
              }
              const at = Date.now()
              setTimer(previous => ({ ...update(previous, at), courseId }))
            }}
          >
            <option value="">general study</option>
            {courses.map(course => (
              <option key={course.id} value={course.id}>{course.name}</option>
            ))}
            <option value="add-course">+ add or edit courses</option>
          </select>
        </label>
        <button onClick={onCourses}>edit courses</button>
      </section>

      <figure>
        <Camera active={running && !resting} onSample={sample} />
        <div className="sesh-actions">
          <button onClick={toggle} disabled={resting}>
          {resting ? 'on break' : running ? 'pause' : paused ? 'resume' : 'start studying!'}
          </button>
          {((running && !resting) || timer.remaining < timer.length * minute) && (
            <button onClick={finishSession}>end session</button>
          )}
        </div>
      </figure>

      <div className="star quiet-score" title="poopoo">
        <img src={star} alt="" />
        {score}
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
            {timer.credits?.[end] || !courses.length
              ? courses.find(c => c.id === timer.credits?.[end]?.id)?.name ?? 'general study'
              : (
                <select
                  aria-label={'assign course for ' + sessionLabel(end)}
                  style={{ font: 'inherit', background: 'transparent', color: 'inherit', border: 0 }}
                  value=""
                  onChange={event => {
                    const id = event.target.value
                    if (!id) return
                    setTimer(t => ({
                      ...t,
                      credits: {
                        ...t.credits,
                        [end]: { id, minutes: (t.durations?.[end] ?? legacyMinutes * 60) / 60 },
                      },
                    }))
                  }}
                >
                  <option value="">general study</option>
                  {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              )} · {sessionLabel(end)} · {duration(timer.durations?.[end] ?? legacyMinutes * 60)}
            {timer.scores?.[end] !== undefined && ` · ${timer.scores[end]}% focus`}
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
        {timer.remaining < timer.length * minute && <button onClick={finishSession}>end session</button>}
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
            {!resting && (running || paused) && <button onClick={finishSession}>end session</button>}
            <button onClick={() => mini.close()}>dock</button>
          </footer>
          </>}
        </main>,
        mini.document.body
      )}
    </main>
  )
}