import { useEffect, useRef, useState } from 'react'
import { speechOptions, transcribeAudio } from '../services/speech'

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

export default function BanglaVoiceInput({ onResult, onBusy, onError, disabled, localSpeech, onAlternative }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  const [status, setStatus] = useState('idle')
  const [regional, setRegional] = useState(false)
  const [choice, setChoice] = useState('')
  const [clip, setClip] = useState(null)
  const [alternative, setAlternative] = useState('')
  const playback = useRef(null)
  const canRecord = navigator.mediaDevices?.getUserMedia && window.MediaRecorder
  const defaultMode = Recognition && (!localSpeech || !canRecord) ? 'browser' : 'standard'
  const mode = choice || (regional ? 'regional' : defaultMode)
  const session = useRef(null)
  const stopVoice = useRef(null)
  const fileInput = useRef(null)
  const listening = status === 'listening' || status === 'recording'
  const busy = disabled || status !== 'idle'

  useEffect(() => {
    if (!localSpeech) return
    const controller = new AbortController()
    speechOptions(controller.signal)
      .then((options) => {
        if (!controller.signal.aborted) setRegional(options.regional === true)
      })
      .catch(() => {
        if (!controller.signal.aborted) setRegional(false)
      })
    return () => controller.abort()
  }, [localSpeech])

  useEffect(() => {
    if (!clip) return
    const url = URL.createObjectURL(clip.file)
    playback.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [clip])

  useEffect(
    () => () => {
      session.current?.abort()
    },
    [],
  )

  function start(compare = false) {
    setChoice(mode)
    if (!compare) setClip(null)
    setAlternative('')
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
    if (text === null) return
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

  async function convert(file, signal, compare = false) {
    setStatus('processing')
    const primary = mode === 'regional' ? 'regional' : 'standard'
    const engine = compare ? (clip.engine === 'regional' ? 'standard' : 'regional') : primary
    try {
      const transcript = await transcribeAudio(file, signal, engine)
      if (signal.aborted) return
      if (compare) {
        setAlternative(transcript)
        finish(signal, null)
        return
      }
      if (localSpeech) setClip({ file, engine, transcript })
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
        if (!blocked && error !== 'no-speech') setChoice('standard')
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
      setChoice('standard')
      finish(signal, '', 'লাইভ ভয়েস চালু হয়নি। রেকর্ড করতে আবার চাপ দিন।')
    }
  }

  function toggleVoice() {
    if (listening) {
      stopVoice.current()
      return
    }
    const signal = start()
    if (mode === 'browser') recognizeSpeech(signal)
    else record(signal)
  }

  return (
    <div className="text-center" lang="bn">
      {localSpeech && (
        <div className="mb-6">
          <label htmlFor="speech-model" className="text-sm font-semibold">কথা থেকে লেখা</label>
          <select
            id="speech-model"
            className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
            value={mode}
            disabled={busy}
            onChange={(event) => setChoice(event.target.value)}
          >
            {regional && <option value="regional">আঞ্চলিক বাংলা · Whisper</option>}
            <option value="standard">দ্রুত বাংলা · CTC</option>
            {Recognition && <option value="browser">সরাসরি লেখা · ব্রাউজার</option>}
          </select>
          <p className="mt-2 text-sm text-muted">
            {mode === 'browser'
              ? 'ব্রাউজার মাইকের অডিও অনলাইনে পাঠাতে পারে। অডিও ফাইলে দ্রুত বাংলা ব্যবহার হবে।'
              : mode === 'regional'
                ? 'বরিশাল, রংপুর বা টাঙ্গাইলের ভাষায় বলে দেখুন। থামানোর পর লেখা আসতে কিছুটা সময় লাগবে।'
                : 'রেকর্ড থামানোর পর বাংলা লেখা দেখাবে।'}
          </p>
        </div>
      )}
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
        {status === 'processing' && regional ? 'কথা থেকে লেখা তৈরি হচ্ছে। একটু অপেক্ষা করুন…' : messages[status]}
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
      {clip && (
        <div className="mt-4">
          <audio className="w-full" controls ref={playback} aria-label="রেকর্ডিং শুনুন" />
          {regional && !alternative && (
            <button
              type="button"
              disabled={busy}
              className="block mx-auto mt-3 text-sm font-semibold text-primary hover:underline disabled:opacity-50"
              onClick={() => convert(clip.file, start(true), true)}
            >
              {clip.engine === 'regional' ? 'একই অডিও দ্রুত বাংলাতেও দেখুন' : 'একই অডিও আঞ্চলিক বাংলাতেও দেখুন'}
            </button>
          )}
          {alternative && (
            <div className="mt-3 rounded-lg bg-soft p-3 text-left">
              <p className="text-sm font-semibold text-muted">বিকল্প লেখা</p>
              <p className="mt-1">{alternative}</p>
              <button
                type="button"
                className="mt-2 text-sm font-bold text-primary hover:underline"
                onClick={() => {
                  if (onAlternative(clip.transcript, alternative)) {
                    const engine = clip.engine === 'regional' ? 'standard' : 'regional'
                    setClip({ ...clip, engine, transcript: alternative })
                    setAlternative(clip.transcript)
                  }
                }}
              >
                এই লেখাটি নিন
              </button>
            </div>
          )}
          <button
            type="button"
            className="mt-2 text-sm text-primary hover:underline"
            disabled={busy}
            onClick={() => {
              setClip(null)
              setAlternative('')
            }}
          >
            রেকর্ডিং সরান
          </button>
        </div>
      )}
    </div>
  )
}
