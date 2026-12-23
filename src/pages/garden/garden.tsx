import { useRef, useState } from 'react'
import { useCourses } from '../../store/planner'
import meadow from '../../assets/backgrounds/garden.png'
import './garden.css'

type Credit = { id: string; minutes: number }

function totals() {
  const result = new Map<string, number>()
  try {
    const saved = JSON.parse(localStorage.getItem('idt:pomodoro-v1') ?? '{}')
    const credits: Credit[] = Object.values(saved.credits ?? {})
    for (const { id, minutes } of credits) {
      if (Number.isFinite(minutes) && minutes > 0) {
        result.set(id, (result.get(id) ?? 0) + Math.round(minutes * 60))
      }
    }
  } catch {
    return result
  }
  return result
}

function Tulip({ color, progress }: { color: string; progress: number }) {
  const scale = .46 + progress * .54
  return (
    <svg viewBox="0 0 92 204" aria-hidden="true">
      <g stroke="#BDA28C" strokeWidth=".55" strokeLinecap="round" strokeLinejoin="round" fill="white">
        <path d="M49 68 C49 108 48 137 48 195" strokeWidth=".8" fill="none" />
        <g fill="#c9dba9">
          <path d="M48 195 C35 190 20 160 16 135 Q14 121 7 112 C33 123 48 140 48 174 Z" />
          <path d="M48 195 Q46 125 83 98 C80 137 58 188 49 194 Z" />
        </g>
        <g fill={color} transform={`translate(49 68) scale(${scale} ${Math.sqrt(scale)}) translate(-49 -68)`}>
          <path d="M49 68 C24 67 20 34 31 16 Q34 11 42 20 L57 19 Q64 11 66 15 C82 40 69 65 49 68 Z" />
          <path d="M49 68 C29 55 39 16 48 9 Q50 7 53 10 C64 24 68 54 49 68 Z" />
        </g>
      </g>
    </svg>
  )
}

const plots = [
  [83,89], [33,82], [56,77], [13,70], [69,87], [47,81],
  [78,76], [29,72], [62,86], [88,72], [40,84], [7,69],
  [73,78], [53,85], [23,69], [64,74], [79,88], [49,72],
  [94,88], [36,85], [61,78], [17,68], [75,87], [43,79],
  [55,95], [68,75], [25,83], [86,78], [31,82], [50,85],
  [10,74], [59,93], [90,70], [45,74], [57,85], [71,94],
  [27,79], [81,72], [4,67], [65,92], [54,74], [76,72],
  [38,79], [84,73], [14,83], [70,82], [46,86], [63,95],
]

function time(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  const rest = seconds % 60
  return [hours && hours + ' hr', minutes && minutes + ' min', rest && rest + ' sec']
    .filter(Boolean).join(' ') || '0 min'
}

type Props = {
  preview?: boolean
  onHome?: () => void
  onColors?: () => void
}

export default function Garden({ preview, onHome, onColors }: Props) {
  const courses = useCourses()
  const [saved] = useState(totals)
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)

  const rows = courses.map(course => {
    const seconds = saved.get(course.id) ?? 0
    return { ...course, seconds, count: Math.ceil(seconds / 3600) }
  })

  const flowers = []
  const pages = Math.max(1, Math.ceil(rows.reduce((n, row) => n + row.count, 0) / plots.length))
  let offset = 0

  for (const row of rows) {
    const first = Math.max(0, page * plots.length - offset)
    const last = Math.min(row.count, (page + 1) * plots.length - offset)
    for (let i = first; i < last; i++) {
      const index = (offset + i) % plots.length
      const [x, y] = plots[index]
      const progress = Math.min(1, row.seconds / 3600 - i)
      const height = (7.2 + (y - 68) * .14) * (.5 + .5 * progress)
      const style = {
        left: x + '%', bottom: (100 - y) + '%', height: height + '%',
        transform: 'translateX(-50%) rotate(' + ((index * 7 + 5) % 13 - 6) + 'deg)',
      }
      const flower = <Tulip color={row.color} progress={progress} />
      const label = row.name + ' · ' + time(row.seconds)
      flowers.push(preview
        ? <span className="bloom" key={index} style={style}>{flower}</span>
        : <button key={index} className="bloom" style={style} title={label}
            aria-label={label + ' · tulip ' + (i + 1)}
            onClick={() => {
              setSelected(row.id)
              dialog.current?.showModal()
            }}>{flower}</button>)
    }
    offset += row.count
  }

  const field = (
    <span className="garden-field" style={{ backgroundImage: 'url(' + meadow + ')' }}>
      {flowers}
    </span>
  )

  if (preview) return field

  const course = rows.find(row => row.id === selected)
  return (
    <main className="garden">
      {field}
      <h1>touch grass</h1>
      <aside>
        <p>one full grown tulip is one hour studying in a specific course.</p>
        <button onClick={onColors}>edit course colors</button>
      </aside>
      <section className="garden-list" aria-label="course progress">
        {rows.map(row => (
          <button key={row.id} onClick={() => {
            setSelected(row.id)
            dialog.current?.showModal()
          }}>
            <Tulip color={row.color} progress={1} />
            <span>{row.name}</span>
            <span>{time(row.seconds)}</span>
          </button>
        ))}
      </section>
      {pages > 1 && (
        <nav aria-label="garden pages">
          <button disabled={!page} onClick={() => setPage(page - 1)}>prev</button>
          {page + 1} / {pages}
          <button disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>next</button>
        </nav>
      )}
      <button className="garden-home" onClick={onHome}>home</button>
      <dialog ref={dialog} aria-label="course progress">
        {course && (
          <>
            <Tulip color={course.color} progress={1} />
            <h2>{course.name}</h2>
            <p>{time(course.seconds)} studied</p>
            <p>{time(3600 - course.seconds % 3600)} until the next bloom</p>
            <button onClick={() => dialog.current?.close()}>back to garden</button>
          </>
        )}
      </dialog>
    </main>
  )
}