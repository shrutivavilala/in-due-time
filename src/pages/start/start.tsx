import './start.css'
import background from '../../assets/backgrounds/startscreen.png'

export default function Start({ onStart }: { onStart: () => void }) {
  return (
    <section
      className="start-screen"
      style={{ backgroundImage: `url(${background})` }}
    >
      <h1 className="start-title" aria-label="in due time">

        <span className="word" aria-hidden="true">
          <span>i</span>
          <span>n</span>
        </span>

        <span className="word" aria-hidden="true">
          <span>d</span>
          <span>u</span>
          <span>e</span>
        </span>

        <span className="word" aria-hidden="true">
          <span>t</span>
          <span>i</span>
          <span>m</span>
          <span>e</span>
        </span>

      </h1>

      <button className="start-button" type="button" onClick={onStart}>
        <span className="start-label">start</span>
      </button>
    </section>
  )
}