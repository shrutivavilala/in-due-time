import { useRef, useState } from 'react'
import Start from './pages/start/start'
import Home from './pages/home/home'
import meadow from './assets/backgrounds/garden.png'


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

type Course = { id: string; name: string; color: string }

function readCourses(): Course[] {
  try {
    const data = JSON.parse(localStorage.getItem('idt:courses') ?? '[]')
    return Array.isArray(data) ? data.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.color === 'string') : []
  } catch {
    return []
  }
}

type Props = {
  preview?: boolean
  onHome?: () => void

}

function Garden({ preview, onHome }: Props) {
  const [courses, setCourses] = useState(readCourses)
  const colors = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')

  function changeColor(id: string, color: string) {
    const next = readCourses().map(c => c.id === id ? { ...c, color } : c)
    try {
      localStorage.setItem('idt:courses', JSON.stringify(next))
      setCourses(next)
      setError('')
    } catch {
      setError('could not save this color')
    }
  }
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
        <button onClick={() => colors.current?.showModal()}>edit course colors</button>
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
      <dialog ref={colors} aria-label="edit course colors">
        <h2>edit course colors</h2>
        {!courses.length && <p>no courses saved yet</p>}
        {courses.map(c => (
          <label key={c.id} className="flower-color">
            {c.name}
            <input type="color" value={c.color} onChange={e => changeColor(c.id, e.target.value)} />
          </label>
        ))}
        {error && <p role="alert">{error}</p>}
        <button onClick={() => colors.current?.close()}>back to garden</button>
      </dialog>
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

const styles = `
.garden .flower-color {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px;
}
.garden dialog { max-height: 85dvh; overflow: auto; }
.dashboard button.meadow { background: transparent; color: inherit; }
.garden {
  position: relative;
  height: 100dvh;
  overflow: hidden;
  background: #e4edce;
  color: #597f7b;
  font: 700 clamp(16px, 1.85vw, 31px)/1.4 Gaegu, cursive;
}

.garden button {
  background: transparent;
  color: inherit;
  font: inherit;
}

.garden-field,
.dashboard .meadow .garden-field {
  display: block;
  position: absolute;
  inset: 0;
  background-position: center;
  background-size: 100% 100%;
  background-repeat: no-repeat;
}

.dashboard .meadow {
  cursor: pointer;
}

.garden h1 {
  position: absolute;
  top: 5%;
  left: 3.5%;
  color: #bda795;
  font: 700 min(4.45vw, 8vh) Mali, sans-serif;
}

.garden aside {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 42%;
  padding: .55em 1em .25em;
  background: #fafbf0ed;
}

.garden aside button {
  float: right;
  color: #bc7589;
}

.garden .garden-home {
  position: absolute;
  bottom: 0;
  right: 0;
  padding: .15em 1.5em;
  background: #d2bca8;
  color: #735756;
}

.garden nav {
  position: absolute;
  right: 3%;
  top: 5%;
  background: #fffbf1db;
}

.garden nav button {
  padding: .15em .65em;
}

.garden nav button:disabled {
  opacity: .4;
}

.garden .bloom,
.dashboard .meadow .bloom {
  position: absolute;
  width: auto;
  aspect-ratio: 92 / 204;
  padding: 0;
  right: auto;
  transform-origin: bottom center;
}

.bloom svg {
  display: block;
  height: 100%;
  width: 100%;
  transform-origin: 52% 96%;
}

.garden dialog {
  margin: auto;
  width: min(340px, 88vw);
  background: #fffaf0;
  color: #597f7b;
  font: 700 19px Gaegu, cursive;
  text-align: center;
  border: 0;
  border-radius: 18px;
  padding: 24px;
  overflow-wrap: anywhere;
}

.garden dialog svg {
  height: 82px;
}

.garden dialog h2 {
  font: 700 24px Mali, sans-serif;
  color: #b56f83;
  margin-bottom: 12px;
}

.garden dialog button {
  background: #fbe6ea;
  margin-top: 16px;
  padding: 6px 16px;
  color: #835464;
}

.garden dialog::backdrop {
  background: #5a59452e;
  backdrop-filter: blur(3px);
}

@media (prefers-reduced-motion: no-preference) {
  .garden h1, .garden aside, .garden dialog[open] {
    animation: meadow-rise .48s ease-out;
  }

  .garden .bloom svg {
    animation: sprout .55s ease-out;
    transition: transform .28s ease;
  }

  .garden .bloom:hover svg,
  .garden .bloom:focus-visible svg {
    transform: rotate(7deg) scale(1.22);
  }

  @keyframes meadow-rise {
    from { opacity: 0; transform: translateY(10px); }
  }

  @keyframes sprout {
    from { opacity: 0; transform: scale(.4); }
    70% { transform: scale(1.08); }
    to { transform: scale(1); }
  }
}

@media (max-aspect-ratio: 4/3) {
  .garden {
    display: flex;
    flex-direction: column;
    padding-top: 12vh;
    background: linear-gradient(#dfeff9 0 12vh, #e4edce 12vh);
  }

  .garden .garden-field {
    position: relative;
    aspect-ratio: 1366 / 769;
    flex: none;
  }

  .garden h1 {
    top: 3vh;
    font-size: min(7vw, 5vh);
  }

  .garden aside {
    position: relative;
    width: 100%;
    padding: 16px;
  }

  .garden nav { top: 3vh; }
}

.garden-list {
  display: none;
}

@media (aspect-ratio > 4/3) {
  .garden aside {
    font-size: min(1.85vw, 2.86vh);
  }
}

@media (max-aspect-ratio: 4/3) {
  .garden-list {
    display: grid;
    overflow: auto;
    padding: 0 5vw;
    margin-bottom: 48px;
  }

  .garden-list button {
    display: grid;
    grid-template-columns: 24px 1fr auto;
    gap: 12px;
    align-items: center;
    text-align: left;
    padding: 10px 0;
    overflow-wrap: anywhere;
    border-bottom: 1px solid #fafbf0;
  }

  .garden-list svg {
    height: 36px;
  }

  .garden .garden-home {
    padding: .5em 1.5em;
  }
}
`

export default function App() {
  const [page, setPage] = useState<'start' | 'home' | 'garden'>('start')
  const home = () => setPage('home')
  const entered = page === 'home'

  return (
    <>
      <style>{styles}</style>
      {page === 'garden' ? (
        <Garden onHome={home} />
      ) : (
        <div className={entered ? 'room entered' : 'room'}>
          <div className="bedroom" inert={entered}>
            <Start onStart={home} />
          </div>
          {entered && (
            <Home
              onBack={() => setPage('start')}
              onGarden={() => setPage('garden')}
              preview={<Garden preview />}
            />
          )}
        </div>
      )}
    </>
  )
}
