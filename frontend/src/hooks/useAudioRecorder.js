import { useState, useRef, useCallback, useEffect } from 'react'

/**
 * Audio recorder with Voice Activity Detection (VAD) v7.
 *
 * Key optimization: recording starts ONLY when speech is detected,
 * not when listening begins. This keeps audio files small (~1-3s)
 * and Groq STT fast (~0.2s instead of 1-2s).
 *
 * - Threshold 140: ignores ambient noise
 * - Min speech 500ms: discards noise bursts
 * - Analyser before compressor: accurate VAD
 */
export function useAudioRecorder({
  onSpeechEnd,
  silenceThreshold = 70,
  silenceTimeout = 350,
  maxRecordingDuration = 30000,
  minSpeechDuration = 500,
} = {}) {
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)

  const streamRef = useRef(null)
  const cleanStreamRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const audioChunksRef = useRef([])
  const audioContextRef = useRef(null)
  const analyserRef = useRef(null)
  const animFrameRef = useRef(null)
  const silenceTimerRef = useRef(null)
  const maxDurationTimerRef = useRef(null)
  const speechStartTimeRef = useRef(null)
  const isRecordingRef = useRef(false)
  const isSpeakingRef = useRef(false)
  const isListeningRef = useRef(false)
  const onSpeechEndRef = useRef(onSpeechEnd)

  useEffect(() => { onSpeechEndRef.current = onSpeechEnd }, [onSpeechEnd])

  const blobToBase64 = useCallback((blob) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result.split(',')[1])
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  }, [])

  // ── Start recording (called when speech detected) ───────
  const startRecording = useCallback(() => {
    if (!cleanStreamRef.current || !isListeningRef.current || isRecordingRef.current) return
    audioChunksRef.current = []

    try {
      const recorder = new MediaRecorder(cleanStreamRef.current, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm',
      })
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data)
      }
      mediaRecorderRef.current = recorder
      recorder.start(50)
      isRecordingRef.current = true
    } catch (err) {
      console.error('Failed to start recording:', err)
    }
  }, [])

  // ── Stop recording and send audio ──────────────────────
  const stopAndSendRecording = useCallback(() => {
    if (maxDurationTimerRef.current) {
      clearTimeout(maxDurationTimerRef.current)
      maxDurationTimerRef.current = null
    }

    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
      isRecordingRef.current = false
      return
    }

    const recorder = mediaRecorderRef.current
    recorder.onstop = async () => {
      isRecordingRef.current = false
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
      audioChunksRef.current = []

      if (audioBlob.size > 500) {
        const base64 = await blobToBase64(audioBlob)
        onSpeechEndRef.current?.(base64)
      }
    }
    recorder.stop()
  }, [blobToBase64])

  // ── Discard current recording ──────────────────────────
  const discardRecording = useCallback(() => {
    if (mediaRecorderRef.current?.state !== 'inactive') {
      mediaRecorderRef.current.onstop = () => {
        audioChunksRef.current = []
        isRecordingRef.current = false
      }
      mediaRecorderRef.current.stop()
    } else {
      audioChunksRef.current = []
      isRecordingRef.current = false
    }
  }, [])

  // ── Monitor audio level + VAD ──────────────────────────
  const monitorAudioLevel = useCallback(() => {
    if (!analyserRef.current) return
    const analyser = analyserRef.current
    const dataArray = new Uint8Array(analyser.frequencyBinCount)

    const check = () => {
      if (!isListeningRef.current) return

      analyser.getByteFrequencyData(dataArray)

      const sampleRate = audioContextRef.current?.sampleRate || 16000
      const binWidth = sampleRate / analyser.fftSize
      const startBin = Math.floor(300 / binWidth)
      const endBin = Math.min(Math.floor(3000 / binWidth), dataArray.length)
      let sum = 0
      for (let i = startBin; i < endBin; i++) sum += dataArray[i]
      const average = sum / (endBin - startBin || 1)

      setAudioLevel(Math.min(average / 100, 1))
      const speechDetected = average > silenceThreshold

      if (speechDetected) {
        if (!isSpeakingRef.current) {
          // ★ Speech just started — begin recording NOW (not before)
          isSpeakingRef.current = true
          speechStartTimeRef.current = Date.now()
          setIsSpeaking(true)
          startRecording()

          if (maxDurationTimerRef.current) clearTimeout(maxDurationTimerRef.current)
          maxDurationTimerRef.current = setTimeout(() => {
            if (isSpeakingRef.current) {
              isSpeakingRef.current = false
              setIsSpeaking(false)
              stopAndSendRecording()
            }
          }, maxRecordingDuration)
        }
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current)
          silenceTimerRef.current = null
        }
      } else if (isSpeakingRef.current) {
        if (!silenceTimerRef.current) {
          silenceTimerRef.current = setTimeout(() => {
            const speechDuration = Date.now() - (speechStartTimeRef.current || 0)
            isSpeakingRef.current = false
            setIsSpeaking(false)
            silenceTimerRef.current = null

            if (speechDuration >= minSpeechDuration) {
              stopAndSendRecording()
            } else {
              discardRecording()
            }
          }, silenceTimeout)
        }
      }

      animFrameRef.current = requestAnimationFrame(check)
    }
    check()
  }, [silenceThreshold, silenceTimeout, maxRecordingDuration, minSpeechDuration,
      startRecording, stopAndSendRecording, discardRecording])

  // ── Start listening ────────────────────────────────────
  const startListening = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 16000,
        },
      })
      streamRef.current = stream

      const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 })
      const source = ctx.createMediaStreamSource(stream)

      const highpass = ctx.createBiquadFilter()
      highpass.type = 'highpass'
      highpass.frequency.value = 85
      highpass.Q.value = 0.7

      const lowpass = ctx.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.value = 8000
      lowpass.Q.value = 0.7

      // ★ Analyser BEFORE compressor — true signal for VAD
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 512
      analyser.smoothingTimeConstant = 0.6

      source.connect(highpass)
      highpass.connect(lowpass)
      lowpass.connect(analyser)

      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -35
      compressor.knee.value = 10
      compressor.ratio.value = 4
      compressor.attack.value = 0.003
      compressor.release.value = 0.15

      const dest = ctx.createMediaStreamDestination()
      lowpass.connect(compressor)
      compressor.connect(dest)
      cleanStreamRef.current = dest.stream

      audioContextRef.current = ctx
      analyserRef.current = analyser

      isListeningRef.current = true
      setIsListening(true)

      // ★ DON'T start recording here — wait for speech detection
      monitorAudioLevel()

      return true
    } catch (err) {
      console.error('Failed to start listening:', err)
      return false
    }
  }, [monitorAudioLevel])

  // ── Stop listening ─────────────────────────────────────
  const stopListening = useCallback(() => {
    isListeningRef.current = false

    if (maxDurationTimerRef.current) { clearTimeout(maxDurationTimerRef.current); maxDurationTimerRef.current = null }
    if (animFrameRef.current) { cancelAnimationFrame(animFrameRef.current); animFrameRef.current = null }
    if (silenceTimerRef.current) { clearTimeout(silenceTimerRef.current); silenceTimerRef.current = null }
    if (mediaRecorderRef.current?.state !== 'inactive') mediaRecorderRef.current?.stop()
    if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null }
    if (cleanStreamRef.current) { cleanStreamRef.current.getTracks().forEach(t => t.stop()); cleanStreamRef.current = null }
    if (audioContextRef.current) { audioContextRef.current.close(); audioContextRef.current = null }

    isRecordingRef.current = false
    isSpeakingRef.current = false
    setIsListening(false)
    setIsSpeaking(false)
    setAudioLevel(0)
    audioChunksRef.current = []
  }, [])

  return { isListening, isSpeaking, audioLevel, startListening, stopListening }
}
