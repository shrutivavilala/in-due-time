import { useRef, useState } from 'react'
import player from '../../assets/decor/ipod.png'
import './ipod.css'

type Playlist = {
  id: string
  name: string
  link: string
}

const key = 'idt:playlists'

function validLink(link: string) {
  try {
    const url = new URL(link)

    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password
    )
  } catch {
    return false
  }
}

function load(): Playlist[] {
  try {
    const saved = localStorage.getItem(key)

    if (saved) {
      const parsed = JSON.parse(saved)

      if (!Array.isArray(parsed)) return []

      return parsed.filter(
        item =>
          typeof item?.id === 'string' &&
          typeof item?.name === 'string' &&
          typeof item?.link === 'string' &&
          validLink(item.link)
      )
    }

    const previous = JSON.parse(
      localStorage.getItem('idt:spotify-playlists') ?? '[]'
    )

    if (!Array.isArray(previous)) return []

    return previous
      .filter(
        item =>
          typeof item?.name === 'string' &&
          /^[a-zA-Z0-9]{22}$/.test(item.id)
      )
      .map(item => ({
        id: item.id,
        name: item.name,
        link: `https://open.spotify.com/playlist/${item.id}`,
      }))
  } catch {
    return []
  }
}

export default function Ipod() {
  const [lists, setLists] = useState(load)
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')

  const dialog = useRef<HTMLDialogElement>(null)

  const current = lists[0]

  function save(next: Playlist[]) {
    setLists(next)

    try {
      localStorage.setItem(
        key,
        JSON.stringify(next)
      )

      setWarning('')
    } catch {
      setWarning('couldn’t save your playlists')
    }
  }

  function select(index: number) {
    save([
      ...lists.slice(index),
      ...lists.slice(0, index),
    ])

    dialog.current?.close()
  }

  function open() {
    setError('')
    dialog.current?.showModal()
  }

  function add(form: HTMLFormElement) {
    const data = new FormData(form)

    const name = String(data.get('name')).trim()
    const link = String(data.get('link')).trim()

    if (!name) {
      setError('enter a playlist name')
      return
    }

    if (!validLink(link)) {
      setError('enter a valid https link')
      return
    }

    const existing = lists.find(
      item => item.link === link
    )

    save([
      {
        id: existing?.id ?? crypto.randomUUID(),
        name,
        link,
      },
      ...lists.filter(item => item.link !== link),
    ])

    form.reset()
    dialog.current?.close()
  }

  function remove(id: string) {
    save(
      lists.filter(item => item.id !== id)
    )
  }

  return (
    <section
      className="ipod"
      aria-label="music player"
    >
      <div className="pod-body">
        <img src={player} alt="" />

        <button
          className="pod-screen"
          onClick={open}
          aria-label="manage playlists"
        >
          <small>my playlists</small>

          <span aria-live="polite">
            {current?.name ?? '+ add playlist'}
          </span>

          <small>
            {current ? `1 / ${lists.length}` : ''}
          </small>
        </button>

        <button
          className="pod-prev"
          aria-label="previous playlist"
          disabled={lists.length < 2}
          onClick={() => select(-1)}
        />

        <button
          className="pod-next"
          aria-label="next playlist"
          disabled={lists.length < 2}
          onClick={() => select(1)}
        />

        <button
          className="pod-menu"
          aria-label="add playlist"
          onClick={open}
        >
          +
        </button>

        {current && (
          <a
            className="pod-open"
            aria-label="open playlist"
            href={current.link}
            target="_blank"
            rel="noopener noreferrer"
          />
        )}
      </div>

      <dialog
        className="pod-dialog"
        ref={dialog}
        aria-label="my playlists"
        onClick={event => {
          if (event.target === dialog.current) {
            dialog.current?.close()
          }
        }}
      >
        <div className="pod-content">
          <button
            className="pod-close"
            aria-label="close"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>

          <h2>my playlists</h2>

          <div className="pod-list">
            {lists.map((item, index) => (
              <div
                className="pod-row"
                key={item.id}
              >
                <button
                  onClick={() => select(index)}
                >
                  {item.name}
                </button>

                <button
                  aria-label={`remove ${item.name}`}
                  onClick={() => remove(item.id)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={event => {
              event.preventDefault()
              add(event.currentTarget)
            }}
          >
            <label>
              playlist name

              <input
                name="name"
                placeholder="type here"
                maxLength={45}
                required
              />
            </label>

            <label>
              playlist link

              <input
                name="link"
                type="url"
                placeholder="paste link here"
                required
              />
            </label>

            {error && (
              <p className="pod-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit">
              save playlist
            </button>
          </form>
        </div>
      </dialog>

      {warning && (
        <p role="alert">{warning}</p>
      )}
    </section>
  )
}