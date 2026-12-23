import star from '../../assets/decor/star.png'
import camera from '../../assets/decor/camera.png'
import cat from '../../assets/cat/suspicious - Copy.png'
import Ipod from './ipod'
import './study.css'

export default function Study({
  onHome,
}: {
  onHome: () => void
}) {
  return (
    <main className="study">
      <header>
        <h1>study time!</h1>
        <p>dont leave or else</p>
      </header>

      <section className="course-box">
        what studying

        <button disabled>
          edit courses
        </button>
      </section>

      <figure>
        <img
          src={camera}
          alt="Camera with Nyota charm"
        />

        <figcaption>
          face detected
        </figcaption>

        <button disabled>
          start studying!
        </button>
      </figure>

      <div className="star">
        <img src={star} alt="" />
        95%
      </div>

      <img
        className="study-cat"
        src={cat}
        alt=""
      />

      <section className="pomodoro">
        <h2>pomodoro</h2>

        <strong>15:00</strong>

        <div>
          <span>stage</span>

          <button disabled>
            force break
          </button>

          <button disabled>
            recess
          </button>
        </div>
      </section>

      <Ipod />

      <section className="history">
        <h2>past study seshs</h2>
      </section>

      <button
        className="study-home"
        onClick={onHome}
      >
        home
      </button>
    </main>
  )
}