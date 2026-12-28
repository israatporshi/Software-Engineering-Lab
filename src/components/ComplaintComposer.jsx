import { useState } from 'react'
import BanglaVoiceInput from './BanglaVoiceInput'
import ComplaintAnalysis from './ComplaintAnalysis'
import { getApiErrorMessage } from '../services/api'
import { analyzeComplaint, categoryKey, categoryNames, createComplaint } from '../services/complaints'

const input = 'w-full border border-line rounded-lg px-4 py-2.5 text-ink bg-surface'

export default function ComplaintComposer({ user, onSubmitted }) {
  const [text, setText] = useState('')
  const [draft, setDraft] = useState(null)
  const [saved, setSaved] = useState(null)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [recording, setRecording] = useState(false)
  const [citizenId, setCitizenId] = useState('')
  const [transcript, setTranscript] = useState('')
  const [interim, setInterim] = useState('')
  const needsAnalysis = user.cookieSession && draft && !draft.analysis

  function handleSpeech(words, finished) {
    setInterim(finished ? '' : words)
    if (!finished || !words) return
    setText((previous) => [previous.trimEnd(), words].filter(Boolean).join(' '))
    setTranscript((previous) => [previous, words].filter(Boolean).join(' '))
  }

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Location is not supported in this browser.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setDraft((d) => d && { ...d, latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => setError('Could not get your location. You can type the area instead.'),
    )
  }

  const review = async (e) => {
    e.preventDefault()
    if (recording || loading) return
    const description = (draft?.text ?? text).trim()
    if (description.length < 5 || description.length > 5000) {
      setError('অভিযোগটি ৫ থেকে ৫০০০ অক্ষরের মধ্যে লিখুন।')
      return
    }
    setError('')
    setLoading(true)
    try {
      const analysis = user.cookieSession ? await analyzeComplaint(description) : null
      if (user.cookieSession && !analysis?.category) {
        setError('বিশ্লেষণের ফল পাওয়া যায়নি। আবার চেষ্টা করুন।')
        return
      }
      setDraft((previous) => ({
        ...previous,
        text: description,
        analysis,
        category: analysis ? categoryKey(analysis.category) : '',
        location_text: previous?.locationEdited ? previous.location_text : analysis?.locationAddress || '',
      }))
    } catch (err) {
      setError(getApiErrorMessage(err, 'বিশ্লেষণ করা যায়নি। আবার চেষ্টা করুন।'))
    } finally {
      setLoading(false)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (loading || needsAnalysis) return
    setMsg('')
    setError('')
    setLoading(true)
    try {
      const payload = {
        description: draft.text.trim(),
        category: draft.category,
        location_text: draft.location_text || null,
      }
      if (draft.latitude != null) {
        payload.latitude = draft.latitude
        payload.longitude = draft.longitude
      }
      if (transcript) payload.transcript = transcript
      if (user.role_name === 'Operator' && citizenId) {
        payload.citizen_id = Number(citizenId)
      }
      const res = await createComplaint(payload, user.cookieSession)
      const data = res.data.data
      if (data.complaint?.analysis) setSaved(data.complaint)
      else setMsg(`Complaint ${data.complaint?.trackingNumber || data.reference_code} submitted. Analysis unavailable.`)
      setDraft(null)
      setText('')
      setTranscript('')
      onSubmitted?.()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Submit failed.'))
    } finally {
      setLoading(false)
    }
  }

  if (saved) {
    return (
      <div className="grid max-w-2xl gap-4">
        <div role="status" className="rounded-xl border border-line bg-surface p-5">
          <h3 className="text-lg font-bold text-success">Complaint submitted</h3>
          <p className="mt-1 text-sm text-muted">{saved.trackingNumber}</p>
          <p className="mt-3 font-semibold">
            {saved.status === 'ASSIGNED'
              ? 'Assigned to ' + saved.analysis.departmentName
              : 'Pending human review'}
          </p>
          <button className="mt-3 font-bold text-primary hover:underline" onClick={() => setSaved(null)}>
            Report another problem
          </button>
        </div>
        <ComplaintAnalysis analysis={saved.analysis} />
      </div>
    )
  }

  if (draft) {
    const action = needsAnalysis ? 'Analyze again' : 'Submit complaint'
    const progress = needsAnalysis ? 'Analyzing…' : 'Submitting…'
    return (
      <div className="grid gap-5 max-w-5xl items-start xl:grid-cols-2">
        {draft.analysis && (
          <ComplaintAnalysis
            analysis={draft.analysis}
            corrected={categoryNames[draft.category] !== draft.analysis.category}
          />
        )}
        <div className="bg-surface border border-line rounded-xl p-5">
          <h3 className="font-bold text-lg mb-3">Review your complaint</h3>
          {transcript && (
            <div className="mb-4 rounded-lg bg-soft p-3" lang="bn">
              <p className="text-sm text-primary font-bold">মূল ভয়েস ট্রান্সক্রিপ্ট</p>
              <p className="mt-1 break-words">{transcript}</p>
            </div>
          )}
          <form onSubmit={needsAnalysis ? review : submit} className="grid gap-3">
            <label htmlFor="review-description" className="text-sm font-semibold">
              Complaint description
            </label>
            <textarea
              id="review-description"
              className={input}
              rows="3"
              value={draft.text}
              aria-label="Complaint description"
              disabled={loading}
              onChange={(e) => setDraft({ ...draft, text: e.target.value, analysis: null })}
              required
            />
            {!needsAnalysis && (
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="grid gap-1 text-sm font-semibold">
                  Category
                  <select
                    className={input}
                    value={draft.category}
                    aria-label="Category"
                    disabled={loading}
                    required
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                  >
                    <option value="" disabled>
                      Select a category
                    </option>
                    {Object.keys(categoryNames).map((c) => (
                      <option key={c} value={c}>
                        {categoryNames[c].replaceAll('_', ' ').toLowerCase()}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-semibold">
                  Area or landmark
                  <input
                    className={input}
                    placeholder="Area or landmark"
                    disabled={loading}
                    value={draft.location_text}
                    onChange={(e) =>
                      setDraft({ ...draft, location_text: e.target.value, locationEdited: true })
                    }
                  />
                </label>
              </div>
            )}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={useMyLocation}
                className="text-primary font-bold text-sm hover:underline"
              >
                Use my location
              </button>
              {draft.latitude != null && (
                <span className="text-xs text-success font-semibold">Location attached</span>
              )}
            </div>
            {msg && <p className="text-success text-sm">{msg}</p>}
            {error && <p className="text-danger text-sm">{error}</p>}
            <div className="flex gap-3">
              <button
                disabled={loading || draft.text.trim().length < 5}
                className="bg-primary text-white px-6 py-2.5 rounded-lg font-bold hover:bg-deep disabled:opacity-50"
              >
                {loading ? progress : action}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setText(draft.text)
                  setDraft(null)
                  setMsg('')
                  setError('')
                }}
                className="px-4 py-2.5 rounded-lg border border-line font-semibold text-muted hover:text-ink"
              >
                Back
              </button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-surface border border-line rounded-xl p-6 max-w-xl text-center">
      {user.role_name === 'Operator' && (
        <input
          className={`${input} mb-4 text-left`}
          type="number"
          placeholder="Citizen user ID (optional — leave empty to file as yourself)"
          value={citizenId}
          onChange={(e) => setCitizenId(e.target.value)}
        />
      )}
      <BanglaVoiceInput
        localSpeech={user.cookieSession}
        disabled={loading}
        onBusy={(busy) => {
          setRecording(busy)
          setMsg('')
        }}
        onResult={handleSpeech}
        onAlternative={(original, replacement) => {
          if (!text.endsWith(original)) {
            setError('আপনি লেখাটি বদলেছেন। নিজের পরিবর্তন রাখতে প্রয়োজনীয় শব্দগুলো হাতে ঠিক করুন।')
            return false
          }
          setText(text.slice(0, -original.length) + replacement)
          setError('')
          return true
        }}
        onError={setError}
      />
      <form onSubmit={review} className="mt-5 text-left">
        <div className="flex justify-between items-center mb-2">
          <label htmlFor="complaint-text" className="font-bold">
            অভিযোগের বিবরণ
          </label>
          {text && !recording && !loading && (
            <button
              type="button"
              className="text-sm text-primary font-semibold hover:underline"
              onClick={() => {
                setText('')
                setTranscript('')
                setError('')
              }}
            >
              মুছে ফেলুন
            </button>
          )}
        </div>
        <textarea
          id="complaint-text"
          lang="bn"
          className={`${input} text-lg focus:outline-primary`}
          rows="4"
          placeholder="এখানে আপনার কথা দেখা যাবে। চাইলে লিখতেও পারেন।"
          readOnly={recording || loading}
          value={interim ? [text.trimEnd(), interim].filter(Boolean).join(' ') : text}
          onChange={(e) => {
            setText(e.target.value)
            if (!e.target.value.trim()) setTranscript('')
            setError('')
            setMsg('')
          }}
        />
        <p className="text-right text-xs text-muted">{text.length} / 5000</p>
        {!user.cookieSession && (
          <p className="mt-2 text-sm" role="status">
            This server supports manual submission only. For analysis, run <code>npm run demo</code> and sign in there.
          </p>
        )}
        {transcript && !recording && (
          <p className="text-muted text-sm">জমা দেওয়ার আগে লেখাটি ঠিক করে নিতে পারেন।</p>
        )}
        {error && (
          <p role="alert" className="text-danger text-sm mt-2">
            {error}
          </p>
        )}
        {msg && (
          <p role="status" className="text-success text-sm mt-2">
            {msg}
          </p>
        )}
        <button
          disabled={recording || loading || text.trim().length < 5}
          className="mt-3 w-full bg-primary text-white px-6 py-2.5 rounded-lg font-bold hover:bg-deep disabled:opacity-50"
        >
          {user.cookieSession ? (loading ? 'Analyzing…' : 'Analyze complaint') : 'Continue'}
        </button>
      </form>
    </div>
  )
}
