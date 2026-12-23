import { useState } from 'react'
import Start from './pages/start/start'
import Home from './pages/home/home'
import Study from './pages/study/study'
import Courses from './pages/courses/courses'

export default function App() {
  const [page, setPage] = useState<'start' | 'home' | 'study' | 'courses'>('start')
  const [fromStudy, setFromStudy] = useState(false)
  const home = () => setPage('home')

  function openCourses() {
    setFromStudy(page === 'study')
    setPage('courses')
  }

  if (page === 'courses') {
    return <Courses onHome={home} onBack={fromStudy ? () => setPage('study') : undefined} />
  }

  if (page === 'study') return <Study onHome={home} onCourses={openCourses} />

  return (
    <div className={page === 'home' ? 'room entered' : 'room'}>
      <div className="bedroom" inert={page === 'home'}>
        <Start onStart={home} />
      </div>
      {page === 'home' && (
        <Home onBack={() => setPage('start')} onStudy={() => setPage('study')} onCourses={openCourses} />
      )}
    </div>
  )
}
