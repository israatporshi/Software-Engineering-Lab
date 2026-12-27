import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import BanglaVoiceInput from './BanglaVoiceInput'
import { transcribeAudio } from '../services/speech'

vi.mock('../services/speech', () => ({ transcribeAudio: vi.fn() }))

let root
async function mount() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  const props = { onResult: vi.fn(), onBusy: vi.fn(), onError: vi.fn() }
  root = createRoot(host)
  await act(async () => root.render(<BanglaVoiceInput {...props} />))
  const toggle = () => act(async () => host.querySelector('button').click())
  return { ...props, toggle }
}

afterEach(async () => {
  await act(async () => root.unmount())
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

function mockRecognition() {
  const speech = {
    start: vi.fn(),
    stop: vi.fn(() => speech.onend()),
    abort: vi.fn(),
  }
  vi.stubGlobal('SpeechRecognition', function SpeechRecognition() {
    return speech
  })
  return speech
}

test('live Bengali revisions replace partial words and finish once', async () => {
  const speech = mockRecognition()
  const { toggle, onResult, onBusy } = await mount()
  await toggle()
  expect(speech.lang).toBe('bn-BD')
  speech.onresult({ results: [[{ transcript: 'পান' }]] })
  expect(onResult).toHaveBeenLastCalledWith('পান', false)
  const part = Object.assign([{ transcript: 'পানি নেই' }], { isFinal: true })
  speech.onresult({ results: [part] })
  await toggle()
  speech.onend()
  expect(onResult).toHaveBeenLastCalledWith('পানি নেই', true)
  expect(onResult).toHaveBeenCalledTimes(3)
  expect(onBusy).toHaveBeenLastCalledWith(false)
})

test('live speech stops automatically and delivers the last words once', async () => {
  vi.useFakeTimers()
  const speech = mockRecognition()
  const { toggle, onResult, onBusy } = await mount()
  await toggle()
  speech.onresult({ results: [[{ transcript: 'পানি নেই' }]] })
  await act(async () => {
    vi.advanceTimersByTime(30000)
  })
  expect(speech.stop).toHaveBeenCalledOnce()
  expect(onResult).toHaveBeenCalledTimes(2)
  expect(onResult).toHaveBeenLastCalledWith('পানি নেই', true)
  expect(onBusy).toHaveBeenLastCalledWith(false)
})

test('recording fallback stops the track and passes the clip to transcription', async () => {
  const stop = vi.fn()
  const stream = { getTracks: () => [{ stop }] }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => stream } })
  vi.stubGlobal(
    'MediaRecorder',
    class {
      start() {
        this.state = 'recording'
      }
      stop() {
        this.state = 'inactive'
        this.ondataavailable({ data: new Blob(['test audio']) })
        this.onstop()
      }
    },
  )
  transcribeAudio.mockResolvedValueOnce('ড্রেন বন্ধ')
  const { toggle, onResult } = await mount()
  await toggle()
  await toggle()
  expect(stop).toHaveBeenCalled()
  expect(transcribeAudio).toHaveBeenCalledOnce()
  expect(onResult).toHaveBeenLastCalledWith('ড্রেন বন্ধ', true)
})

test('microphone denial leaves the user free to type or upload audio', async () => {
  const getUserMedia = vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError'))
  vi.stubGlobal('MediaRecorder', class {})
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  const { toggle, onError, onBusy } = await mount()
  await toggle()
  expect(onBusy).toHaveBeenLastCalledWith(false)
  expect(onError).toHaveBeenLastCalledWith(expect.stringContaining('অনুমতি'))
  expect(transcribeAudio).not.toHaveBeenCalled()
})
