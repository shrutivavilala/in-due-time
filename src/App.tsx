import Settings from './pages/settings/settings'
import { useState } from 'react'
import Start from './pages/start/start'
import Home from './pages/home/home'
import Study from './pages/study/study'
import Courses from './pages/courses/courses'
import Garden from './pages/garden/garden'
import Almanac from './pages/almanac/almanac'

type Page = 'start' | 'home' | 'study' | 'courses' | 'garden' | 'almanac' | 'settings'

export default function App() {
  const [page, setPage] = useState<Page>('start')
  const [back, setBack] = useState<'home' | 'study' | 'garden'>('home')
  const home = () => setPage('home')

  function openCourses() {
    setBack(page === 'study' || page === 'garden' ? page : 'home')
    setPage('courses')
  }

  if (page === 'settings') return <Settings onHome={home} onCalendar={() => setPage('almanac')} />
  if (page === 'study') return <Study onHome={home} onCourses={openCourses} />
  if (page === 'garden') return <Garden onHome={home} onColors={openCourses} />
  if (page === 'almanac') return <Almanac onHome={home} />
  if (page === 'courses') {
    return (
      <Courses
        onHome={home}
        onBack={back === 'home' ? undefined : () => setPage(back)}
        backLabel={back === 'garden' ? 'touch grass' : 'study time!'}
      />
    )
  }

  return (
    <div className={page === 'home' ? 'room entered' : 'room'}>
      <div className="bedroom" inert={page === 'home'}>
        <Start onStart={home} />
      </div>
      {page === 'home' && (
        <Home
          onBack={() => setPage('start')}
          onStudy={() => setPage('study')}
          onCourses={openCourses}
          onGarden={() => setPage('garden')}
          onSettings={() => setPage('settings')}
          onAlmanac={() => setPage('almanac')}
        />
      )}
    </div>
  )
}