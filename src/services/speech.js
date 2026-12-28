import api from './api'

const sampleRate = 16000

function encodeMonoPcm16(audio) {
  const pcm = new DataView(new ArrayBuffer(audio.length * 2))
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i))
  for (let i = 0; i < audio.length; i++) {
    let sample = 0
    for (const channel of channels) sample += channel[i]
    const mono = Math.max(-1, Math.min(1, sample / channels.length))
    pcm.setInt16(i * 2, Math.round(mono * 32767), true)
  }
  return pcm.buffer
}

export async function speechOptions(signal) {
  const { data } = await api.get('/complaints/transcribe/options', { signal, timeout: 5000 })
  return data
}

export async function transcribeAudio(file, signal, engine = 'standard') {
  if (file.size > 12 * 1024 * 1024) throw new Error('১২ মেগাবাইটের ছোট অডিও বেছে নিন।')
  const decoder = new OfflineAudioContext(1, 1, sampleRate)
  const audio = await decoder.decodeAudioData(await file.arrayBuffer())
  if (audio.duration > 30) throw new Error('একবারে সর্বোচ্চ ৩০ সেকেন্ডের অডিও দিন।')

  const response = await api.post('/complaints/transcribe', encodeMonoPcm16(audio), {
    params: { engine },
    headers: { 'Content-Type': 'application/octet-stream' },
    signal,
    timeout: 120000,
  })
  return response.data.data.transcript.trim()
}
