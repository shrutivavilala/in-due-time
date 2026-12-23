import { clockText } from '../../store/preferences'
import { useEffect, useRef, useState } from 'react'
import {
  useCourses, useEvents, useTasks, getToday, toggleTask,
  saveEvent, deleteEvent, saveTask, deleteTask,
} from '../../store/planner'
import type { CalendarEvent, Task } from '../../store/planner'
import { useGoogleCalendar } from './gcal'
import type { Remote } from './gcal'
import './almanac.css'

const art = Object.values(import.meta.glob<string>('../../assets/nyota/locked.{png,PNG}', {
  eager: true, query: '?url', import: 'default',
}))[0]

type View = 'day' | 'week' | 'month'
type Item = Task | CalendarEvent
type Editor = { kind: 'task' | 'event'; date: string; item?: Item }
const weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const parse = (day: string) => new Date(day + 'T12:00:00')
const pad = (n: number) => String(n).padStart(2, '0')

function shift(day: string, days: number, months = 0) {
  const d = parse(day)
  if (months) {
    const original = d.getDate()
    d.setMonth(d.getMonth() + months, 1)
    d.setDate(Math.min(original, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
  }
  d.setDate(d.getDate() + days)
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
}

function label(day: string, format: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  return parse(day).toLocaleDateString('en-US', format).toLowerCase()
}

export default function Almanac({ onHome }: { onHome: () => void }) {
  const courses = useCourses()
  const tasks = useTasks()
  const events = useEvents()
  const [today, setToday] = useState(getToday)
  const [date, setDate] = useState(getToday)
  const [view, setView] = useState<View>('month')
  const [filter, setFilter] = useState('')
  const [editor, setEditor] = useState<Editor | null>(null)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const clock = setInterval(() => setToday(getToday()), 30000)
    return () => clearInterval(clock)
  }, [])

  const month = date.slice(0, 7)
  const first = month + '-01'
  const start = view === 'month' ? shift(first, -parse(first).getDay())
    : view === 'week' ? shift(date, -parse(date).getDay()) : date
  const count = view === 'day' ? 1 : view === 'week' ? 7
    : shift(start, 35).slice(0, 7) === month ? 42 : 35
  const days = Array.from({ length: count }, (_, i) => shift(start, i))
  const title = view === 'month' ? label(date, { month: 'long', year: 'numeric' })
    : view === 'week' ? label(start) + ' – ' + label(days[6]) + ', ' + days[6].slice(0, 4)
    : label(date, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })

  function courseOf(item: Item) {
    return courses.find(c => item.courseId ? c.id === item.courseId :
      'course' in item && item.course.trim().toLowerCase() === c.name.toLowerCase())
  }

  const matches = (item: Item) => !filter || courseOf(item)?.id === filter
  const agenda = events.filter(matches).sort((a, b) =>
    (a.date + a.startTime).localeCompare(b.date + b.startTime))
  const google = useGoogleCalendar(start, shift(start, count), today, shift(today, 30))
  const order = (a: CalendarEvent, b: CalendarEvent) =>
    (a.date + a.startTime).localeCompare(b.date + b.startTime)
  const upcoming = [...agenda.filter(e => e.date >= today), ...(filter ? [] : google.upcoming)].sort(order)
  const list = tasks.filter(matches).sort((a, b) => Number(a.done) - Number(b.done)
    || (a.dueDate || 'z').localeCompare(b.dueDate || 'z'))
  const items: Item[] = [[...agenda, ...(filter ? [] : google.events)].sort(order), list].flat()
  const task = editor?.item && 'text' in editor.item ? editor.item : undefined
  const event = editor?.item && 'title' in editor.item ? editor.item : undefined

  function move(n: number) {
    setDate(view === 'month' ? shift(date, 0, n) : shift(date, n * count))
  }

  function open(kind: Editor['kind'], day: string, item?: Item) {
    setError('')
    setEditor({ kind, date: day, item })
    dialog.current?.showModal()
  }

  function edit(item: Item) {
    if ('text' in item) open('task', item.dueDate ?? '', item)
    else open('event', item.date, item)
  }

  function save(form: HTMLFormElement) {
    if (!editor) return
    const data = new FormData(form)
    const get = (key: string) => String(data.get(key) ?? '').trim()
    const name = get('name')
    if (!name) return setError('give it a name first!')
    const day = get('date')
    const id = editor.item?.id ?? crypto.randomUUID()
    const course = courses.find(c => c.id === get('course'))
    const startTime = get('start')
    const endTime = get('end')
    if (endTime && (!startTime || endTime <= startTime)) {
      return setError('choose a start time before the end time')
    }
    const saved = editor.kind === 'task'
      ? saveTask({ id, text: name, dueDate: day || null, courseId: course?.id ?? null,
          done: task?.done ?? false, createdAt: task?.createdAt ?? new Date().toISOString() })
      : saveEvent({ id, title: name, date: day, startTime, endTime,
          course: course?.name ?? (get('course') === 'legacy' ? event?.course ?? '' : ''),
          courseId: course?.id, location: get('location'), notes: get('notes'), isTest: data.has('test') })
    if (saved) {
      if (day) setDate(day)
      if (filter && course?.id !== filter) setFilter('')
      dialog.current?.close()
    }
  }

  function entry(item: Item, side = false) {
    if ('googleUrl' in item) {
      const remote = item as Remote
      return (
        <div className="alm-entry" key={remote.id}>
          <a href={remote.googleUrl} target="_blank" rel="noopener noreferrer"
            title={'open in google calendar · ' + remote.title}>
            {side && <small>{label(remote.date)} </small>}
            {remote.startTime && <small>{clockText(remote.startTime)} </small>}
            {remote.title}
          </a>
        </div>
      )
    }
    const isTask = 'text' in item
    const color = courseOf(item)?.color ?? (isTask ? '#aecfbd' : '#f3b0c1')
    const day = isTask ? item.dueDate : item.date
    const name = isTask ? item.text : item.title
    return (
      <div className="alm-entry" key={item.id}>
        {isTask && side && <input type="checkbox" checked={item.done}
          aria-label={'complete ' + name} onChange={() => toggleTask(item.id)} />}
        <button onClick={() => edit(item)} title={name} style={{ borderLeftColor: color }}
          className={isTask && item.done ? 'alm-done' : ''}>
          {side && day && <small>{label(day)} </small>}
          {!isTask && item.startTime && <small>{clockText(item.startTime)} </small>}
          {name}
        </button>
      </div>
    )
  }

  return (
    <main className="almanac">
      <section className="alm-main">
        <header>
          <h1>almanac</h1>
          <div className="alm-tabs">
            {(['day', 'week', 'month'] as const).map(v =>
              <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}
          </div>
        </header>
        <div className="alm-tools">
          <select aria-label="filter by course" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="">all courses</option>
            {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <div>
            <button aria-label="previous" onClick={() => move(-1)}>‹</button>
            <h2 aria-live="polite">{title}</h2>
            <button aria-label="next" onClick={() => move(1)}>›</button>
          </div>
          <button onClick={() => setDate(today)}>today</button>
        </div>
        <div className={'alm-grid alm-' + view} style={{ gridTemplateRows: view === 'month'
          ? 'auto repeat(' + count / 7 + ', minmax(0,1fr))' : undefined }}>
          {view === 'month' && weekdays.map(w => <b key={w}>{w}</b>)}
          {days.map(day => {
            const rows = items.filter(i => ('text' in i ? i.dueDate : i.date) === day)
            return (
              <section key={day} className={view === 'month' && !day.startsWith(month) ? 'alm-muted' : ''}>
                <button className="alm-date" aria-current={day === today ? 'date' : undefined}
                  aria-label={'add event on ' + day} onClick={() => open('event', day)}>
                  <span>{view !== 'month' && weekdays[parse(day).getDay()] + ' '}{Number(day.slice(-2))}</span>
                  <span>+</span>
                </button>
                {rows.map(i => entry(i))}
                {view === 'day' && <button onClick={() => open('task', day)}>+ task</button>}
              </section>
            )
          })}
        </div>
      </section>
      <aside>
        <section>
          <h2>upcoming <button aria-label="new event" onClick={() => open('event', date)}>+</button></h2>
          <div>{upcoming.length ? upcoming.map(i => entry(i, true)) : <p>nothing planned yet</p>}</div>
        </section>
        <section>
          <h2>tasks <button aria-label="new task" onClick={() => open('task', date)}>+</button></h2>
          <div>{list.length ? list.map(i => entry(i, true)) : <p>no tasks yet</p>}</div>
        </section>
        {art && <img src={art} alt="" />}
      </aside>
      {google.status && google.connected && <small className="alm-sync" role="status">{google.status}</small>}
      <button className="alm-home" onClick={onHome}>home</button>
      <dialog ref={dialog} aria-label="planner" onClose={() => setEditor(null)}>
        {editor && <form onSubmit={e => { e.preventDefault(); save(e.currentTarget) }}>
          <h2>{editor.item ? 'edit ' : 'new '}{editor.kind}</h2>
          <label>name<input name="name" required autoFocus defaultValue={task?.text ?? event?.title} /></label>
          <label>{editor.kind === 'task' ? 'due date (optional)' : 'date'}
            <input type="date" name="date" defaultValue={editor.date} required={editor.kind === 'event'} />
          </label>
          <label>course
            <select name="course" defaultValue={editor.item
              ? courseOf(editor.item)?.id ?? (event?.course ? 'legacy' : '') : filter}>
              <option value="">no course</option>
              {event?.course && !courseOf(event) && <option value="legacy">{event.course}</option>}
              {courses.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
            </select>
          </label>
          {editor.kind === 'event' && <>
            <div><label>starts<input type="time" name="start" defaultValue={event?.startTime} /></label>
              <label>ends<input type="time" name="end" defaultValue={event?.endTime} /></label></div>
            <label>location<input name="location" defaultValue={event?.location} /></label>
            <label>notes<textarea name="notes" defaultValue={event?.notes} /></label>
            <label><input type="checkbox" name="test" defaultChecked={event?.isTest} /> test or quiz</label>
          </>}
          {error && <p role="alert">{error}</p>}
          <footer>
            {editor.item && <button type="button" onClick={() => {
              if (window.confirm('delete this ' + editor.kind + '?') &&
                (task ? deleteTask(task.id) : event && deleteEvent(event.id))) dialog.current?.close()
            }}>delete</button>}
            <button type="button" onClick={() => dialog.current?.close()}>cancel</button>
            <button type="submit">save!</button>
          </footer>
        </form>}
      </dialog>
    </main>
  )
}