import { windowlightName } from './project/demo-info'
import preview from './project/windowlight-preview.json'

const button = document.querySelector<HTMLButtonElement>('#preview')!
const shape = document.querySelector('#play-shape')!
const time = document.querySelector('#preview-time')!
const canvas = document.querySelector<HTMLCanvasElement>('#preview-wave')!
const ctx = canvas.getContext('2d')!
const audio = new Audio()
audio.preload = 'none'
audio.src = './demo/windowlight/preview.mp3'
const wave = preview.peaks
function draw(progress: number) {
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  wave.forEach((peak, i) => {
    ctx.fillStyle = i / wave.length < progress ? '#e0c5ff' : '#8f739e'
    const h = Math.max(2, peak * 44)
    ctx.fillRect((i * canvas.width) / wave.length, (46 - h) / 2, 2.5, h)
  })
}
function sync() {
  const playing = !audio.paused
  shape.setAttribute('d', playing ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M8 5 19 12 8 19Z')
  button.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + windowlightName + ' preview')
  button.setAttribute('aria-pressed', String(playing))
  draw(audio.duration ? audio.currentTime / audio.duration : 0)
  const seconds = playing ? Math.floor(audio.currentTime) : preview.duration
  time.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
button.disabled = false
button.onclick = () => {
  if (audio.paused)
    void audio.play().catch(() => {
      time.textContent = 'Unavailable'
    })
  else audio.pause()
}
for (const name of ['play', 'pause', 'timeupdate', 'ended']) audio.addEventListener(name, sync)
sync()
