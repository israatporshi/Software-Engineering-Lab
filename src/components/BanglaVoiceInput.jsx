import { useEffect, useRef, useState } from 'react'
import { transcribeAudio } from '../services/speech'

const recordingLimitMs = 29000
const permissionError = 'মাইকের অনুমতি দিন অথবা অডিও ফাইল বেছে নিন।'

function joinTranscript(parts) {
  return parts.map((part) => part[0].transcript.trim()).join(' ').trim()
}

const messages = {
  idle: 'মাইকে চাপ দিয়ে বাংলায় বলুন',
  starting: 'মাইক্রোফোনের অনুমতি দিন…',
  listening: 'শুনছি… শেষ হলে থামান',
  recording: 'রেকর্ড হচ্ছে… শেষ হলে থামান',
  processing: 'কথা থেকে লেখা তৈরি হচ্ছে…',
}

export default function BanglaVoiceInput({ onResult, onBusy, onError, disabled }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  const [status, setStatus] = useState('idle')
  const [recordInstead, setRecordInstead] = useState(!Recognition)
  const session = useRef(null)
  const stopVoice = useRef(null)
  const fileInput = useRef(null)
  const listening = status === 'listening' || status === 'recording'
  const busy = disabled || status !== 'idle'

  useEffect(
    () => () => {
      session.current?.abort()
    },
    [],
  )

  function start() {
    const controller = new AbortController()
    session.current = controller
    onError('')
    onBusy(true)
    return controller.signal
  }

  function finish(signal, text, error) {
    if (signal.aborted) return
    session.current.abort()
    session.current = null
    stopVoice.current = null
    setStatus('idle')
    onBusy(false)
    onResult(text || '', true)
    if (error) onError(error)
    else if (!text) onError('কথা বোঝা যায়নি। আবার বলুন অথবা লিখুন।')
  }

  function setRecordingLimit(signal, stop) {
    function stopRecording() {
      clearTimeout(timer)
      setStatus('processing')
      stop()
    }
    const timer = setTimeout(stopRecording, recordingLimitMs)
    signal.addEventListener('abort', () => clearTimeout(timer))
    stopVoice.current = stopRecording
  }

  async function convert(file, signal) {
    setStatus('processing')
    try {
      const transcript = await transcribeAudio(file, signal)
      finish(signal, transcript)
    } catch (error) {
      const message =
        error.response?.data?.message ||
        (error.name === 'Error' ? error.message : 'অডিও থেকে লেখা তৈরি করা যায়নি। আবার চেষ্টা করুন।')
      finish(signal, '', message)
    }
  }

  async function record(signal) {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      finish(signal, '', 'এখানে মাইক চালু করা যাচ্ছে না। অডিও ফাইল দিন অথবা লিখুন।')
      return
    }
    setStatus('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const release = () => stream.getTracks().forEach((track) => track.stop())
      if (signal.aborted) return release()
      signal.addEventListener('abort', release)
      const recorder = new MediaRecorder(stream)
      const chunks = []
      recorder.ondataavailable = (event) => chunks.push(event.data)
      recorder.onerror = () => finish(signal, '', 'রেকর্ডিংয়ে সমস্যা হয়েছে। আবার চেষ্টা করুন।')
      recorder.onstop = () => {
        release()
        if (!signal.aborted) convert(new Blob(chunks, { type: recorder.mimeType }), signal)
      }
      recorder.start()
      setStatus('recording')
      setRecordingLimit(signal, () => {
        if (recorder.state === 'recording') recorder.stop()
      })
    } catch (error) {
      const message =
        error.name === 'NotAllowedError'
          ? permissionError
          : 'মাইক্রোফোন চালু করা যায়নি। অডিও ফাইল দিন অথবা লিখুন।'
      finish(signal, '', message)
    }
  }

  function recognizeSpeech(signal) {
    let heard = ''
    let confirmed = ''
    try {
      const recognition = new Recognition()
      recognition.lang = 'bn-BD'
      recognition.interimResults = true
      recognition.continuous = true
      recognition.onresult = ({ results }) => {
        if (signal.aborted) return
        const parts = Array.from(results)
        heard = joinTranscript(parts)
        confirmed = joinTranscript(parts.filter((part) => part.isFinal))
        onResult(heard, false)
      }
      recognition.onerror = ({ error }) => {
        if (signal.aborted) return
        const blocked = error === 'not-allowed'
        if (!blocked && error !== 'no-speech') setRecordInstead(true)
        finish(
          signal,
          confirmed,
          blocked ? permissionError : 'কথা শোনা যায়নি। আবার মাইকে চাপ দিন বা অডিও ফাইল দিন।',
        )
      }
      recognition.onend = () => finish(signal, heard || confirmed)
      signal.addEventListener('abort', () => recognition.abort())
      recognition.start()
      if (signal.aborted) return
      setStatus('listening')
      setRecordingLimit(signal, () => recognition.stop())
    } catch {
      setRecordInstead(true)
      finish(signal, '', 'লাইভ ভয়েস চালু হয়নি। রেকর্ড করতে আবার চাপ দিন।')
    }
  }

  function toggleVoice() {
    if (listening) {
      stopVoice.current()
      return
    }
    const signal = start()
    if (recordInstead) record(signal)
    else recognizeSpeech(signal)
  }

  return (
    <div className="text-center" lang="bn">
      <button
        type="button"
        onClick={toggleVoice}
        disabled={busy && !listening}
        aria-label={listening ? 'Stop recording' : 'Speak in Bangla'}
        className={`mx-auto flex size-20 items-center justify-center rounded-full ring-8 ring-soft transition-colors disabled:opacity-60 ${
          listening ? 'bg-accent text-deep' : 'bg-primary text-white hover:bg-deep'
        }`}
      >
        <svg
          width="34"
          height="34"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          {listening ? (
            <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" />
          ) : (
            <>
              <rect x="9" y="2" width="6" height="13" rx="3" />
              <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6" />
            </>
          )}
        </svg>
      </button>
      <p className="mt-5 font-bold text-lg" role="status">
        {messages[status]}
      </p>
      <input
        ref={fileInput}
        type="file"
        accept="audio/*"
        className="hidden"
        aria-label="Bangla audio file"
        onChange={(event) => {
          const file = event.target.files[0]
          event.target.value = ''
          if (file && !busy) convert(file, start())
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => fileInput.current.click()}
        className="text-primary font-semibold hover:underline disabled:opacity-50"
      >
        অডিও ফাইল বেছে নিন
      </button>
      <span className="text-sm text-muted"> · সর্বোচ্চ ৩০ সেকেন্ড</span>
    </div>
  )
}
