import { useEffect, useRef, useState } from 'react'
import type { FaceDetector } from '@mediapipe/tasks-vision'
import frame from '../../assets/decor/camera.png'
import './camera.css'

type Props = {
  active: boolean
  onSample: (visible: boolean) => void
}

export default function Camera({ active, onSample }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem('idt:camera') !== 'off' }
    catch { return true }
  })
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const el = video.current
    if (!enabled || !active || !el) return

    let stopped = false
    let stream: MediaStream | undefined
    let model: FaceDetector | undefined
    let interval = 0
    let lastFrame = -1

    function stop() {
      stopped = true
      window.clearInterval(interval)
      stream?.getTracks().forEach(track => track.stop())
      model?.close()
      if (el && el.srcObject === stream) el.srcObject = null
    }

    function fail(reason: string) {
      if (stopped) return
      setError(reason)
      setEnabled(false)
    }

    async function start() {
      if (!el) return
      if (!navigator.mediaDevices?.getUserMedia) {
        fail('use localhost or HTTPS')
        return
      }

      try {
        setStatus('allow camera access')
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
        })

        if (stopped) return stop()

        const track = stream.getVideoTracks()[0]
        track.onended = () => fail('camera disconnected')
        el.srcObject = stream
        await el.play()
        if (stopped) return
      } catch (err) {
        fail(err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'camera blocked · allow in site settings'
          : 'camera busy or unavailable')
        return
      }

      try {
        setStatus('loading detector…')
        const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision')
        const base = import.meta.env.BASE_URL + 'mediapipe'
        const files = await FilesetResolver.forVisionTasks(base)
        if (stopped) return

        model = await FaceDetector.createFromOptions(files, {
          baseOptions: { modelAssetPath: base + '/face.tflite' },
          runningMode: 'VIDEO',
          minDetectionConfidence: 0.55,
        })

        if (stopped) return stop()

        interval = window.setInterval(() => {
          if (stopped || !model || document.hidden) return
          if (el.readyState < 2 || el.currentTime === lastFrame || stream?.getVideoTracks()[0]?.muted) {
            setStatus('waiting for video')
            return
          }

          lastFrame = el.currentTime
          try {
            const result = model.detectForVideo(el, performance.now())
            const present = result.detections.length > 0
            setStatus('camera on')
            onSample(present)
          } catch {
            fail('detector stopped · retry')
          }
        }, 500)
      } catch {
        fail('check public/mediapipe files')
      }
    }

    void start()
    return stop
  }, [active, enabled, onSample])

  return (
    <>
      <div className="camera-area">
        <div className="camera-art">
          <video ref={video} autoPlay playsInline muted />
          <img src={frame} alt="Camera with Nyota charm" />
          <button
            className="lens"
            aria-pressed={enabled}
            aria-label={enabled ? 'turn camera off' : 'enable camera during study'}
            onClick={() => {
              setError('')
              setStatus('starting…')
              setEnabled(!enabled)
              try {
                localStorage.setItem('idt:camera', enabled ? 'off' : 'on')
              } catch {
                setError('preference not saved')
              }
            }}
          >
            {enabled && active ? 'turn off' : enabled ? 'auto on' : 'enable cam'}
          </button>
        </div>
      </div>
      <figcaption>
        {error || (enabled ? active ? status : 'auto · study only' : 'camera off')}
      </figcaption>
    </>
  )
}
