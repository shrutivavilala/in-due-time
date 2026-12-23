import { timeInZone } from '../../store/preferences'
import { useEffect, useRef, useState } from 'react'

import Garden from '../garden/garden'
import cat from '../../assets/cat/party-green.png'

import {
  useCourses,
  useTasks,
  useEvents,
  addTask,
  toggleTask,
  deleteTask,
  saveEvent,
  deleteEvent,
  getToday,
} from '../../store/planner'

import type { CalendarEvent } from '../../store/planner'

import './home.css'

function getGreeting() {
  const hour = Number(timeInZone(new Date()).slice(0, 2))

  if (hour >= 5 && hour < 12) return 'good morning!'
  if (hour >= 12 && hour < 18) return 'good afternoon!'
  if (hour >= 18 && hour < 22) return 'good evening'

  return 'go to sleep!'
}

function emptyEvent(): CalendarEvent {
  return {
    id: crypto.randomUUID(),
    title: '',
    date: getToday(),
    startTime: '',
    endTime: '',
    course: '',
    location: '',
    notes: '',
  }
}

function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(
    'en-US',
    {
      month: 'short',
      day: 'numeric',
    }
  ).toLowerCase()
}

function Tasks() {
  const tasks = useTasks()
  const courses = useCourses()
  const [subject, setSubject] = useState('')
  const [draft, setDraft] = useState('')

  const visibleTasks = tasks.filter(
    task => !task.dueDate || task.dueDate <= getToday()
  )

  return (
    <section className="daily">
      <h2>today's tasks</h2>

      <div className="entries">
        {visibleTasks.map(task => (
          <div className="entry" key={task.id}>
            <label>
              <input
                type="checkbox"
                checked={task.done}
                onChange={() => toggleTask(task.id)}
              />

              <span>{task.text}</span>
            </label>

            <button
              aria-label={`delete ${task.text}`}
              onClick={() => deleteTask(task.id)}
            >
              ×
            </button>
          </div>
        ))}

        <form
          onSubmit={event => {
            event.preventDefault()

            if (addTask(draft, subject || null)) {
              setDraft('')
            }
          }}
        >
          <button type="submit" aria-label="add task">
            +
          </button>

          <input
            placeholder="add a task"
            aria-label="new task"
            value={draft}
            onChange={event => setDraft(event.target.value)}
          />
          {courses.length > 0 && (
            <select className="task-course" aria-label="task course" value={subject}
              onChange={event => setSubject(event.target.value)}>
              <option value="">course</option>
              {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
        </form>
      </div>
    </section>
  )
}

function Commitments() {
  const events = useEvents()
  const courses = useCourses()

  const dialog = useRef<HTMLDialogElement>(null)

  const [draft, setDraft] = useState(emptyEvent)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')

  const upcoming = events
    .filter(event => event.date >= getToday())
    .sort((a, b) =>
      `${a.date}${a.startTime}`.localeCompare(
        `${b.date}${b.startTime}`
      )
    )

  function openNewEvent() {
    setDraft(emptyEvent())
    setEditing(false)
    setError('')
    dialog.current?.showModal()
  }

  function openEvent(event: CalendarEvent) {
    setDraft({ ...event, course: courses.find(c => c.id === event.courseId)?.name ?? event.course })
    setEditing(true)
    setError('')
    dialog.current?.showModal()
  }

  function update(field: keyof CalendarEvent, value: string) {
    setDraft(previous => ({
      ...previous,
      [field]: value,
    }))

    setError('')
  }

  function handleSave() {
    if (!draft.title.trim()) {
      setError('give your event a name!')
      return
    }

    if (draft.endTime && !draft.startTime) {
      setError('choose a start time first!')
      return
    }

    if (
      draft.startTime &&
      draft.endTime &&
      draft.endTime <= draft.startTime
    ) {
      setError('end time needs to be after start time!')
      return
    }

    const course = courses.find(c => c.name.toLowerCase() === draft.course.trim().toLowerCase())
    if (saveEvent({ ...draft, courseId: course?.id, title: draft.title.trim() })) {
      dialog.current?.close()
    }
  }

  return (
    <section className="future">
      <h2>future commitments</h2>

      <div className="entries">
        {upcoming.map(event => (
          <button
            className="event-row"
            key={event.id}
            onClick={() => openEvent(event)}
          >
            <span className="event-date">
              {formatDate(event.date)}
            </span>

            <span>{event.title}</span>
          </button>
        ))}

        <button
          className="add-event"
          onClick={openNewEvent}
        >
          + add event
        </button>
      </div>

      <dialog
        className="event-popup"
        ref={dialog}
        onClick={event => {
          if (event.target === dialog.current) {
            dialog.current?.close()
          }
        }}
      >
        <form
          className="event-form"
          onSubmit={event => {
            event.preventDefault()
            handleSave()
          }}
        >
          <div className="popup-heading">
            <h2>
              {editing ? 'edit event' : 'new event!'}
            </h2>

            <button
              type="button"
              aria-label="close"
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
          </div>

          <label>
            event name
            <input
              required
              placeholder="what's happening?"
              value={draft.title}
              onChange={event =>
                update('title', event.target.value)
              }
            />
          </label>

          <label>
            date
            <input
              required
              type="date"
              value={draft.date}
              onChange={event =>
                update('date', event.target.value)
              }
            />
          </label>

          <div className="event-times">
            <label>
              starts
              <input
                type="time"
                value={draft.startTime}
                onChange={event =>
                  update('startTime', event.target.value)
                }
              />
            </label>

            <label>
              ends
              <input
                type="time"
                value={draft.endTime}
                onChange={event =>
                  update('endTime', event.target.value)
                }
              />
            </label>
          </div>

          <label>
            course
            <input
              placeholder="optional"
              list="course-options"
              value={draft.course}
              onChange={event =>
                update('course', event.target.value)
              }
            />
          </label>

          <datalist id="course-options">
            {courses.map(c => <option key={c.id} value={c.name} />)}
          </datalist>

          <label>
            location
            <input
              placeholder="optional"
              value={draft.location}
              onChange={event =>
                update('location', event.target.value)
              }
            />
          </label>

          <label>
            notes
            <textarea
              placeholder="anything to remember?"
              rows={2}
              value={draft.notes}
              onChange={event =>
                update('notes', event.target.value)
              }
            />
          </label>

          {error && (
            <p className="event-error" role="alert">
              {error}
            </p>
          )}

          <div className="popup-actions">
            {editing && (
              <button
                className="delete-event"
                type="button"
                onClick={() => {
                  if (deleteEvent(draft.id)) {
                    dialog.current?.close()
                  }
                }}
              >
                delete
              </button>
            )}

            <button
              className="cancel-event"
              type="button"
              onClick={() => dialog.current?.close()}
            >
              cancel
            </button>

            <button
              className="save-event"
              type="submit"
            >
              save!
            </button>
          </div>
        </form>
      </dialog>
    </section>
  )
}

export default function Home({
  onBack,
  onSettings,
  onAlmanac,
  onStudy,
  onGarden,
  onCourses,
}: {
  onBack: () => void
  onSettings: () => void
  onAlmanac: () => void
  onStudy: () => void
  onGarden: () => void
  onCourses: () => void
}) {
  const [greeting, setGreeting] = useState(getGreeting)

  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })

    const clock = setInterval(() => {
      setGreeting(getGreeting())
    }, 60000)

    return () => clearInterval(clock)
  }, [])

  return (
    <main className="dashboard">
      <nav aria-label="options">
        <h2>Options &lt;3</h2>

        <span aria-current="page">home</span>

        <button onClick={onStudy}>study time!</button>
        <button onClick={onAlmanac}>almanac</button>
        <button onClick={onCourses}>courses</button>
        <button onClick={onGarden}>touch grass (sorta)</button>
        <button onClick={onSettings}>settings</button>

        <button className="back" onClick={onBack}>
          start screen
        </button>
      </nav>

      <h1
        className="greeting"
        ref={heading}
        tabIndex={-1}
        aria-label={greeting}
      >
        <svg aria-hidden="true" viewBox="0 0 700 150">
          <path
            id="arc"
            fill="none"
            d="M12 126 Q350 48 688 126"
          />

          <text textAnchor="middle">
            <textPath href="#arc" startOffset="50%">
              {greeting}
            </textPath>
          </text>
        </svg>
      </h1>

      <Tasks />

      <Commitments />

      <button className="meadow" onClick={onGarden}>
        <Garden preview />
        <span>touch grass</span>
      </button>

      <img className="party-cat" src={cat} alt="" />
    </main>
  )
}