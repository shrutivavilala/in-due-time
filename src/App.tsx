import Study from './pages/study/study'
import { useState } from 'react'
import Start from './pages/start/start'
import Home from './pages/home/home'

export default function App() {
  const [entered, setEntered] = useState(false)
  const [study, setStudy] = useState(false)
  if (study) return <Study onHome={() => setStudy(false)} />

  return (
    <div className={entered ? 'room entered' : 'room'}>
      <div className="bedroom" inert={entered}>
        <Start onStart={() => setEntered(true)} />
      </div>
      {entered && <Home onStudy={() => setStudy(true)} onBack={() => setEntered(false)} />}
    </div>
  )
}
