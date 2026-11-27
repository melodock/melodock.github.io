const button = document.querySelector<HTMLButtonElement>('#preview')!
const shape = document.querySelector('#play-shape')!
const time = document.querySelector('#preview-time')!
const canvas = document.querySelector<HTMLCanvasElement>('#preview-wave')!
const ctx = canvas.getContext('2d')!
const audio = new Audio()
audio.preload = 'none'
audio.src = './demo/preview.wav'
const wave: number[] = [
  0.99, 0.54, 0.49, 0.41, 0.5, 0.1, 0.42, 0.83, 0.55, 0.36, 0.7, 0.47, 0.69, 0.33, 0.42, 0.22, 0.95,
  0.48, 0.47, 0.46, 0.54, 0.1, 0.79, 0.34, 0.46, 0.39, 0.29, 0.77, 0.68, 0.34, 0.44, 0.85, 0.91,
  0.48, 0.42, 0.44, 0.6, 0.1, 0.42, 0.81, 0.49, 0.35, 0.7, 0.53, 0.63, 0.29, 0.47, 0.24, 1.0, 0.48,
  0.45, 0.43, 0.51, 0.09, 0.84, 0.36, 0.46, 0.37, 0.3, 1.0, 0.64, 0.3, 0.44, 0.24,
]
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
  button.setAttribute('aria-label', (playing ? 'Pause' : 'Play') + ' Night Signal preview')
  button.setAttribute('aria-pressed', String(playing))
  draw(audio.duration ? audio.currentTime / audio.duration : 0)
  time.textContent = playing ? '0:0' + Math.floor(audio.currentTime) : '0:09'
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
