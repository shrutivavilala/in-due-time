import { useRef, useState } from 'react'
import { getToday, useTasks, useEvents, useCourses, saveCourse, saveEvent, deleteEvent } from '../../store/planner'
import type { Course, CalendarEvent } from '../../store/planner'
import './courses.css'

const colors = ['#f9bfd0', '#b6bd85', '#b6e0df', '#ffe99d', '#f8f3bf', '#d6c0f8']

function ink(color: string) {
  const rgb = [1, 3, 5].map(i => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4
  })
  const light = rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722
  return light > .59 ? '#57444b' : light > .18 ? '#160f13' : '#fff'
}

function hsv(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  const v = Math.max(r, g, b)
  const d = v - Math.min(r, g, b)
  const h = !d ? 0 : v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d
  return { h: (h * 60 + 360) % 360, s: v ? d / v : 0, v }
}

function hex(h: number, s: number, v: number) {
  return '#' + [5, 3, 1].map(n => {
    const k = (n + h / 60) % 6
    const c = v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)))
    return Math.round(255 * c).toString(16).padStart(2, '0')
  }).join('')
}

function hours(id: string) {
  try {
    const timer = JSON.parse(localStorage.getItem('idt:pomodoro-v1') ?? '{}')
    const credits: { id: string; minutes: number }[] = Object.values(timer.credits ?? {})
    const total = credits.reduce((sum, item) => item.id === id ? sum + item.minutes : sum, 0)
    const seconds = Math.round(total * 60)
    const h = Math.floor(seconds / 3600)
    const m = Math.floor(seconds / 60) % 60
    if (seconds && seconds < 60) return seconds + ' sec'
    if (!h && seconds % 60) return m + ' min ' + seconds % 60 + ' sec'
    if (!h && m) return m + ' min'
    if (m) return h + ' hr ' + m + ' min'
    return h + (h === 1 ? ' hour' : ' hours')
  } catch {
    return '0 hours'
  }
}

type Props = { backLabel?: string; onHome: () => void; onBack?: () => void }

export default function Courses({ onHome, onBack, backLabel }: Props) {
  const courses = useCourses()
  const slots = new Map(courses.map((c, i) => [c.slot ?? i, c]))
  let available = 0
  while (slots.has(available)) available++
  const tasks = useTasks()
  const events = useEvents()
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<Course>({ id: '', name: '', color: colors[0] })
  const [exam, setExam] = useState<CalendarEvent>()
  const [date, setDate] = useState('')
  const [error, setError] = useState('')
  const editing = courses.some(c => c.id === draft.id)

  function nextTest(course: Course) {
    return events.filter(event =>
      (event.courseId ? event.courseId === course.id :
        event.course.trim().toLowerCase() === course.name.toLowerCase()) &&
      event.date >= getToday() &&
      (event.isTest || /\b(test|exam|quiz|midterm|final)\b/i.test(event.title))
    ).sort((a, b) => a.date.localeCompare(b.date))[0]
  }

  const [tone, setTone] = useState(() => hsv(colors[0]))
  const angle = tone.h * Math.PI / 180

  function pick(color: string, next = hsv(color)) {
    setTone(next)
    setDraft(previous => ({ ...previous, color }))
  }

  function point(event: React.PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - box.left) * 2 / box.width - 1
    const y = (event.clientY - box.top) * 2 / box.height - 1
    const h = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360
    const s = Math.min(1, Math.hypot(x, y))
    const v = tone.v || 1
    pick(hex(h, s, v), { h, s, v })
  }

  function open(index: number) {
    const existing = slots.get(index)
    const event = existing ? nextTest(existing) : undefined
    setDraft(existing ?? { id: crypto.randomUUID(), slot: index, name: '', color: colors[index % colors.length] })
    setTone(hsv(existing?.color ?? colors[index % colors.length]))
    setExam(event)
    setDate(event?.date ?? '')
    setError('')
    dialog.current?.showModal()
  }

  function submit() {
    const name = draft.name.trim()
    if (!name) return setError('type a course name')
    if (courses.some(c => c.id !== draft.id && c.name.toLowerCase() === name.toLowerCase())) {
      return setError('that course already has a folder')
    }
    if (!saveCourse({ ...draft, name })) return
    if (date) {
      const event = exam ?? {
        id: crypto.randomUUID(), course: name, startTime: '', endTime: '', notes: '', location: '',
        title: name + ' test', isTest: true,
      }
      if (!saveEvent({
        ...event, date, course: name, courseId: draft.id,
        title: event.isTest && event.title === event.course + ' test' ? name + ' test' : event.title,
      })) return
    } else if (exam && !deleteEvent(exam.id)) return
    dialog.current?.close()
  }

  return (
    <main className="courses">
      <header>
        <h1>courses</h1>
        <button onClick={() => open(available)}>+ add course</button>
      </header>

      <section className="folders" aria-label="courses">
        {Array.from({ length: Math.max(6, courses.length) }, (_, i) => {
          const course = slots.get(i)
          const test = course && nextTest(course)
          const time = course && hours(course.id)
          const count = course && tasks.filter(t => t.courseId === course.id && !t.done).length
          return (
            <button className="folder" style={{ color: ink(course?.color ?? colors[i % colors.length]) }} key={course?.id ?? i}
              aria-label={course ? 'edit ' + course.name : 'new course ' + (i + 1)}
              onClick={() => open(i)}>
              <svg viewBox="0 0 300 234" preserveAspectRatio="none" aria-hidden="true">
                <path fill={course?.color ?? colors[i % colors.length]}
                  d="M0 32 Q0 0 32 0 H116 Q121 0 125 4 L147 26 Q150 29 156 29 H268 Q300 29 300 61 V202 Q300 234 268 234 H32 Q0 234 0 202 Z" />
              </svg>
              {course ? (
                <>
                  <strong title={course.name}>{course.name}</strong>
                  <span>{time} studied</span>
                  <span>{count} outstanding {count === 1 ? 'task' : 'tasks'}</span>
                  <span>next test {test ? new Date(test.date + 'T12:00').toLocaleDateString('en-US',
                    { month: 'short', day: 'numeric' }).toLowerCase() : '____'}</span>
                  <small>edit course</small>
                </>
              ) : <span className="blank-folder">+ add course</span>}
            </button>
          )
        })}
      </section>

      <footer>
        {onBack && <button onClick={onBack}>{backLabel}</button>}
        <button onClick={onHome}>home</button>
      </footer>

      <dialog ref={dialog} aria-label="course details">
        <form onSubmit={event => { event.preventDefault(); submit() }}>
          <h2>{editing ? 'edit course' : 'new course!'}</h2>
          <label>course name
            <input required maxLength={48} value={draft.name} placeholder="type here"
              onChange={event => setDraft({ ...draft, name: event.target.value })} />
          </label>
          <fieldset>
            <legend>folder color</legend>
            {colors.map((color, i) => (
              <button key={color} type="button" aria-pressed={draft.color === color}
                aria-label={['pink', 'sage', 'blue', 'yellow', 'cream', 'lilac'][i]}
                style={{ background: color }} onClick={() => pick(color)} />
            ))}
          </fieldset>
          <section className="color-tools">
            <div className="color-wheel" aria-hidden="true"
              onPointerDown={e => {
                e.currentTarget.setPointerCapture(e.pointerId)
                point(e)
              }}
              onPointerMove={e => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e)
              }}>
              <i style={{ opacity: 1 - tone.v }} />
              <b style={{
                left: (50 + Math.sin(angle) * tone.s * 50) + '%',
                top: (50 - Math.cos(angle) * tone.s * 50) + '%',
              }} />
            </div>
            <section>
              <label className="swatch-preview">
                <input type="color" aria-label="custom color" value={draft.color}
                  onChange={e => pick(e.target.value)} />
                {draft.color}
              </label>
              <label>brightness
                <input type="range" min="0" max="100" value={Math.round(tone.v * 100)}
                  onChange={e => {
                    const v = Number(e.target.value) / 100
                    pick(hex(tone.h, tone.s, v), { ...tone, v })
                  }} />
              </label>
            </section>
          </section>
          <label>next test
            <input type="date" min={getToday()} value={date} onChange={e => setDate(e.target.value)} />
          </label>
          {exam && <p>{date ? exam.title : 'saving will remove “' + exam.title + '” from your calendar'}</p>}
          {error && <p role="alert">{error}</p>}
          <div>
            <button type="button" onClick={() => dialog.current?.close()}>cancel</button>
            <button type="submit">save course</button>
          </div>
        </form>
      </dialog>
    </main>
  )
}