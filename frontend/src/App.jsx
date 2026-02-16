import React, { useState, useEffect, useCallback, useRef } from 'react'
import HeroLanding from './components/HeroLanding'
import ConversationView from './components/ConversationView'
import VoiceSettings from './components/VoiceSettings'
import { useWebSocket } from './hooks/useWebSocket'
import { useAudioRecorder } from './hooks/useAudioRecorder'
import { useAudioPlayer } from './hooks/useAudioPlayer'
// background removed — using solid black

const LANGUAGE_VOICES = {
  en: '21m00Tcm4TlvDq8ikWAM',
  nl: '33TnQ4T1Fu1IUNLy4MCf',
}

export default function App() {
  const [mode, setMode] = useState('landing')
  const [messages, setMessages] = useState([])
  const [status, setStatus] = useState('')
  const [interimText, setInterimText] = useState('') // live transcription while speaking
  const [isProcessing, setIsProcessing] = useState(false)
  const [language, setLanguage] = useState('en')
  const [voiceId, setVoiceId] = useState(LANGUAGE_VOICES['en'])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [orbState, setOrbState] = useState('idle')

  const streamingTextRef = useRef('')
  const isProcessingRef = useRef(false)
  const languageRef = useRef(language)

  useEffect(() => { languageRef.current = language }, [language])

  const { isConnected, sendMessage, addMessageListener } = useWebSocket()
  const { isPlaying, enqueueAudio, flush: flushAudio, stopPlayback } = useAudioPlayer()

  // ── Final audio: sent when user stops speaking ────────────
  const handleSpeechEnd = useCallback(
    (base64Audio) => {
      stopPlayback()
      setInterimText('')

      isProcessingRef.current = true
      setIsProcessing(true)
      setOrbState('thinking')
      streamingTextRef.current = ''

      sendMessage({
        type: 'audio',
        data: base64Audio,
        voice_id: voiceId,
      })
    },
    [sendMessage, voiceId, stopPlayback]
  )

  const { isListening, isSpeaking, audioLevel, startListening, stopListening } =
    useAudioRecorder({
      onSpeechEnd: handleSpeechEnd,
    })

  // ── Orb state ─────────────────────────────────────────────
  useEffect(() => {
    if (mode !== 'conversation') return
    if (isSpeaking) {
      stopPlayback()
      setOrbState('listening')
    } else if (isProcessingRef.current) {
      setOrbState('thinking')
    } else if (isPlaying) {
      setOrbState('speaking')
    } else if (isListening) {
      setOrbState('listening')
    } else {
      setOrbState('idle')
    }
  }, [mode, isSpeaking, isPlaying, isListening])

  // ── WebSocket messages ────────────────────────────────────
  useEffect(() => {
    const unsubscribe = addMessageListener((message) => {
      switch (message.type) {
        case 'interim_transcription':
          // Live transcription while user is still speaking
          setInterimText(message.data)
          break

        case 'transcription':
          setInterimText('')
          setMessages((prev) => [...prev, { role: 'user', content: message.data }])
          setStatus('')
          break

        case 'status':
          setStatus(message.data)
          break

        case 'text_chunk':
          streamingTextRef.current += message.data
          isProcessingRef.current = false
          setIsProcessing(false)
          setOrbState('speaking')
          setMessages((prev) => {
            const updated = [...prev]
            const lastMsg = updated[updated.length - 1]
            if (lastMsg && lastMsg.role === 'assistant' && lastMsg.isStreaming) {
              updated[updated.length - 1] = { ...lastMsg, content: streamingTextRef.current }
            } else {
              updated.push({ role: 'assistant', content: streamingTextRef.current, isStreaming: true })
            }
            return updated
          })
          setStatus('')
          break

        case 'text_done':
          streamingTextRef.current = ''
          isProcessingRef.current = false
          setIsProcessing(false)
          setMessages((prev) => {
            const updated = [...prev]
            const lastMsg = updated[updated.length - 1]
            if (lastMsg && lastMsg.role === 'assistant') {
              updated[updated.length - 1] = { ...lastMsg, content: message.data, isStreaming: false }
            }
            return updated
          })
          setStatus('')
          break

        case 'audio_chunk':
          enqueueAudio(message.data)
          break

        case 'audio_done':
          flushAudio() // flush any remaining buffered audio
          setTimeout(() => {
            if (!isProcessingRef.current) setOrbState('listening')
          }, 300)
          break

        case 'error':
          setStatus('')
          isProcessingRef.current = false
          setIsProcessing(false)
          setOrbState('listening')
          setInterimText('')
          setMessages((prev) => [...prev, { role: 'assistant', content: `Error: ${message.data}`, isError: true }])
          break

        case 'cleared':
          setMessages([])
          setStatus('')
          setInterimText('')
          break

        case 'config_ack':
          break
        default:
          break
      }
    })
    return unsubscribe
  }, [addMessageListener, enqueueAudio, flushAudio])

  // ── Actions ───────────────────────────────────────────────
  const handleLanguageChange = useCallback((newLang) => {
    setLanguage(newLang)
    const newVoice = LANGUAGE_VOICES[newLang] || LANGUAGE_VOICES['en']
    setVoiceId(newVoice)
    sendMessage({ type: 'config', language: newLang, voice_id: newVoice })
  }, [sendMessage])

  const handleStartConversation = useCallback(async () => {
    sendMessage({ type: 'config', language, voice_id: voiceId })
    const started = await startListening()
    if (started) {
      setMode('conversation')
      setOrbState('listening')
    } else {
      alert(language === 'nl'
        ? 'Microfoon toegang is vereist.'
        : 'Microphone access is required.')
    }
  }, [startListening, sendMessage, language, voiceId])

  const handleEndConversation = useCallback(() => {
    stopListening()
    stopPlayback()
    setMode('landing')
    setMessages([])
    setStatus('')
    setInterimText('')
    setIsProcessing(false)
    isProcessingRef.current = false
    setOrbState('idle')
    streamingTextRef.current = ''
    sendMessage({ type: 'clear' })
  }, [stopListening, stopPlayback, sendMessage])

  const handleVoiceChange = useCallback((id) => {
    setVoiceId(id)
    sendMessage({ type: 'config', voice_id: id })
  }, [sendMessage])

  const handleClearChat = useCallback(() => {
    stopPlayback()
    setMessages([])
    setStatus('')
    setInterimText('')
    setIsProcessing(false)
    isProcessingRef.current = false
    streamingTextRef.current = ''
    setOrbState('listening')
    sendMessage({ type: 'clear' })
  }, [sendMessage, stopPlayback])

  return (
    <div className="h-full w-full overflow-hidden relative bg-black">
      <div className="relative z-10 h-full">
        {mode === 'landing' ? (
          <HeroLanding
            onStart={handleStartConversation}
            isConnected={isConnected}
          />
        ) : (
          <ConversationView
            messages={messages}
            status={status}
            interimText={interimText}
            orbState={orbState}
            audioLevel={audioLevel}
            onEnd={handleEndConversation}
            onClearChat={handleClearChat}
            onSettingsClick={() => setSettingsOpen(true)}
            isConnected={isConnected}
            language={language}
          />
        )}
      </div>
      <VoiceSettings
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        voiceId={voiceId}
        onVoiceChange={handleVoiceChange}
      />
    </div>
  )
}
