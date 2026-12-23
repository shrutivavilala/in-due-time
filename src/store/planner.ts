import { dayInZone } from './preferences'
import { useSyncExternalStore } from 'react'

export type Task = {
  id: string
  text: string
  done: boolean
  courseId: string | null
  dueDate: string | null
  createdAt: string
}

export type CalendarEvent = {
  id: string
  title: string
  date: string
  startTime: string
  endTime: string
  course: string
  courseId?: string
  isTest?: boolean
  location: string
  notes: string
}

function createStore<T>(key: string, initial: T[]) {
  let data = initial

  try {
    const saved = localStorage.getItem(key)

    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed)) data = parsed
    }
  } catch {
    console.warn('Could not load planner data.')
  }

  const listeners = new Set<() => void>()

  function subscribe(listener: () => void) {
    listeners.add(listener)

    return () => {
      listeners.delete(listener)
    }
  }

  function getSnapshot() {
    return data
  }

  function update(next: T[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      window.alert('Could not save your changes.')
      return false
    }

    data = next
    listeners.forEach(listener => listener())
    return true
  }

  function useItems() {
    return useSyncExternalStore(subscribe, getSnapshot)
  }

  return { useItems, update, getSnapshot }
}

const tasks = createStore<Task>('idt:tasks', [])
const events = createStore<CalendarEvent>('idt:events', [])


if (tasks.getSnapshot().some(task => !task.id)) {
  tasks.update(
    tasks.getSnapshot().map(task => ({
      ...task,
      id: task.id || crypto.randomUUID(),
      courseId: task.courseId ?? null,
      dueDate: task.dueDate ?? null,
      createdAt: task.createdAt || new Date().toISOString(),
    }))
  )
}

export const useTasks = tasks.useItems
export const useEvents = events.useItems

export function addTask(text: string, courseId: string | null = null) {
  if (!text.trim()) return false

  return tasks.update([
    ...tasks.getSnapshot(),
    {
      id: crypto.randomUUID(),
      text: text.trim(),
      done: false,
      courseId,
      dueDate: null,
      createdAt: new Date().toISOString(),
    },
  ])
}

export function toggleTask(id: string) {
  return tasks.update(
    tasks.getSnapshot().map(task =>
      task.id === id
        ? { ...task, done: !task.done }
        : task
    )
  )
}

export function deleteTask(id: string) {
  return tasks.update(
    tasks.getSnapshot().filter(task => task.id !== id)
  )
}

export function saveEvent(event: CalendarEvent) {
  const current = events.getSnapshot()

  const exists = current.some(item => item.id === event.id)

  return events.update(
    exists
      ? current.map(item => item.id === event.id ? event : item)
      : [...current, event]
  )
}

export function deleteEvent(id: string) {
  return events.update(
    events.getSnapshot().filter(event => event.id !== id)
  )
}

export function getToday() {
  return dayInZone(new Date())
}
export type Course = {
  id: string
  name: string
  color: string
  slot?: number
}

const courses = createStore<Course>('idt:courses', [])

export const useCourses = courses.useItems

export function saveCourse(course: Course) {
  const items = courses.getSnapshot()
  return courses.update(items.some(c => c.id === course.id)
    ? items.map(c => c.id === course.id ? course : c)
    : [...items, course])
}

export function saveTask(task: Task) {
  const current = tasks.getSnapshot()
  if (!task.text.trim()) return false
  const item = { ...task, text: task.text.trim() }
  return tasks.update(current.some(t => t.id === item.id)
    ? current.map(t => t.id === item.id ? item : t)
    : [...current, item])
}