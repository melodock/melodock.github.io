import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readBackup } from '../../src/project/archive'

type SimulatedMidi = {
  requests: MIDIOptions[]
  opens: string[]
  closes: string[]
  send(id: string, ...bytes: number[]): void
  connect(id: string, connected: boolean): void
}

async function openStudio(page: Page) {
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  const saved = page.getByText('Saved locally', { exact: true })
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New session' }).click()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: 'Add track', exact: true }).first().click()
  await page.getByRole('button', { name: /Instrument track Choose/ }).click()
  const library = page.getByRole('dialog', { name: 'Instrument library' })
  await library.getByRole('searchbox').fill('signal synth')
  await library.getByRole('button', { name: 'Add Signal synth', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Change instrument, Signal synth' })).toBeVisible()
}

test('selects a MIDI input and records velocity, pedal sustain and a device disconnect', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const requests: MIDIOptions[] = []
    const opens: string[] = []
    const closes: string[] = []
    const access = new EventTarget()
    const ports = new Map(
      ['pads', 'keys'].map((id) => {
        const device = Object.assign(new EventTarget(), {
          id,
          name: id === 'keys' ? 'Stage Keys' : 'Drum Pads',
          state: 'connected',
          async open() {
            opens.push(id)
            return this
          },
          async close() {
            closes.push(id)
            return this
          },
        })
        return [id, device]
      }),
    )
    Object.assign(access, { inputs: ports })
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      value: async (options: MIDIOptions) => {
        requests.push(options)
        return access
      },
    })
    Object.assign(window, {
      simulatedMidi: {
        requests,
        opens,
        closes,
        send(id, ...bytes) {
          const message = Object.assign(new Event('midimessage'), { data: Uint8Array.from(bytes) })
          ports.get(id)!.dispatchEvent(message)
        },
        connect(id, isConnected) {
          ports.get(id)!.state = isConnected ? 'connected' : 'disconnected'
          access.dispatchEvent(new Event('statechange'))
        },
      } satisfies SimulatedMidi,
    })
  })
  const send = (id: string, ...bytes: number[]) =>
    page.evaluate(
      ([port, data]) =>
        (window as unknown as { simulatedMidi: SimulatedMidi }).simulatedMidi.send(port, ...data),
      [id, bytes] as const,
    )
  const connectionLog = () =>
    page.evaluate(() => {
      const { requests, opens, closes } = (window as unknown as { simulatedMidi: SimulatedMidi })
        .simulatedMidi
      return { requests, opens, closes }
    })
  const pressed = (name: string) => page.getByRole('button', { name: 'Play ' + name, exact: true })
  const setConnection = (connected: boolean) =>
    page.evaluate((plugged) => {
      ;(window as unknown as { simulatedMidi: SimulatedMidi }).simulatedMidi.connect(
        'keys',
        plugged,
      )
    }, connected)

  await openStudio(page)
  expect((await connectionLog()).requests).toEqual([])
  const midiButton = page.getByRole('button', { name: 'MIDI input', exact: true })
  await midiButton.click()
  const dialog = page.getByRole('dialog', { name: 'MIDI input' })
  await dialog.getByRole('button', { name: 'Enable MIDI devices' }).click()
  const inputs = dialog.getByRole('combobox', { name: 'Input device' })
  await expect(inputs).toHaveValue('')
  await inputs.selectOption({ label: 'Stage Keys' })
  await expect(dialog.getByRole('status')).toHaveText('Playing Signal synth')
  await expect.poll(async () => (await connectionLog()).opens).toEqual(['keys'])
  expect((await connectionLog()).requests).toEqual([{ sysex: false }])
  await dialog.getByRole('button', { name: 'Close dialog' }).click()

  await page.getByRole('button', { name: 'Record MIDI', exact: true }).click()
  await expect(page.getByText('Recording MIDI', { exact: true })).toBeVisible()
  await send('pads', 0x90, 65, 100)
  await expect(pressed('F4')).toHaveAttribute('data-held', 'false')
  await send('keys', 0x90, 60, 41)
  await expect(pressed('C4')).toHaveAttribute('data-held', 'true')
  await send('keys', 0xb0, 64, 127)
  await send('keys', 0x90, 60, 0)
  await expect(pressed('C4')).toHaveAttribute('data-held', 'true')
  const clock = page.getByLabel('Bar beat sixteenth')
  await expect(clock).not.toHaveText((await clock.textContent())!)
  await expect(clock).not.toHaveText((await clock.textContent())!)
  await send('keys', 0x90, 64, 108)
  await expect(pressed('E4')).toHaveAttribute('data-held', 'true')
  await send('keys', 0xb0, 64, 0)
  await expect(pressed('C4')).toHaveAttribute('data-held', 'false')
  await expect(pressed('E4')).toHaveAttribute('data-held', 'true')
  await setConnection(false)
  await expect(pressed('E4')).toHaveAttribute('data-held', 'false')
  await expect.poll(async () => (await connectionLog()).closes).toEqual(['keys'])
  await page.getByRole('button', { name: 'Finish MIDI recording' }).click()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()

  await midiButton.click()
  await expect(dialog.getByRole('status')).toHaveText('MIDI device disconnected.')
  await setConnection(true)
  await expect(dialog.getByRole('status')).toHaveText('Playing Signal synth')
  await expect.poll(async () => (await connectionLog()).opens).toEqual(['keys', 'keys'])
  await inputs.selectOption('')
  await expect.poll(async () => (await connectionLog()).closes).toEqual(['keys', 'keys'])
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: 'Projects', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download backup', exact: true }).click()
  const file = await readFile((await (await download).path())!)
  const { project } = await readBackup(new Blob([new Uint8Array(file)]))
  const clip = project.tracks[0].clips[0]
  if (clip.kind !== 'midi') throw new Error('Expected a MIDI take.')
  expect(clip.notes.map(({ pitch, velocity }) => [pitch, velocity])).toEqual([
    [60, 41 / 127],
    [64, 108 / 127],
  ])
  expect(clip.notes[0].length).toBeGreaterThan(0.15)
  expect(clip.notes[0].beat + clip.notes[0].length).toBeGreaterThan(clip.notes[1].beat)
})

test('shows permission errors and leaves computer-key performance available', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      value: async () => {
        throw new DOMException('Permission denied', 'NotAllowedError')
      },
    })
  })
  await openStudio(page)
  await page.getByRole('button', { name: 'MIDI input', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'MIDI input' })
  await settings.getByRole('button', { name: 'Enable MIDI devices' }).click()
  await expect(settings.getByRole('alert')).toContainText('Check the site permission')
  await settings.getByRole('button', { name: 'Close dialog' }).click()
  await page.keyboard.down('a')
  await expect(page.getByRole('button', { name: 'Play C4', exact: true })).toHaveAttribute(
    'data-held',
    'true',
  )
  await page.keyboard.up('a')
})

test('hardware MIDI settings explain the fallback when the API is unavailable', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: undefined }),
  )
  await page.goto('http://127.0.0.1:4174/studio/?demo=night-signal')
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'MIDI input', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'MIDI input' })).toContainText(
    'Use the computer keyboard or on-screen piano.',
  )
})
