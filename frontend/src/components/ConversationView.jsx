import React, { useRef, useEffect } from 'react'
import Orb from './Orb'
import { X, Settings, Trash2 } from 'lucide-react'

const STATUS_LABELS = {
  en: { listening: 'Listening', speaking: 'Speaking', thinking: 'Thinking', ready: 'Ready', prompt: 'Start speaking...', you: 'You', ai: 'Assistant' },
  nl: { listening: 'Luisteren', speaking: 'Spreken', thinking: 'Denken', ready: 'Gereed', prompt: 'Begin te spreken...', you: 'Jij', ai: 'Assistent' },
}

export default function ConversationView({
  messages,
  status,
  interimText = '',
  orbState,
  audioLevel,
  onEnd,
  onClearChat,
  onSettingsClick,
  isConnected,
  language = 'en',
}) {
  const scrollRef = useRef(null)
  const labels = STATUS_LABELS[language] || STATUS_LABELS.en

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, status, interimText])

  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant')
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')

  const orbLabel =
    orbState === 'listening' ? labels.listening
    : orbState === 'speaking' ? labels.speaking
    : orbState === 'thinking' ? labels.thinking
    : labels.ready

  return (
    <div className="h-full flex flex-col items-center justify-between relative">
      <div className="absolute inset-0 z-0 bg-gradient-to-t from-black via-black/80 to-black/60 backdrop-blur-sm" />

      {/* ─── Top bar ─── */}
      <div className="relative z-20 w-full flex items-center justify-between px-6 py-6 md:px-12 md:py-8">
        <div className="flex items-center gap-3">
          <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]' : 'bg-red-400'}`} />
          <span className="text-xs uppercase tracking-[0.2em] text-white/40 font-medium">{orbLabel}</span>
          <span className="text-[10px] uppercase tracking-[0.15em] text-white/20 ml-2 border border-white/10 px-2 py-0.5 rounded">
            {language === 'nl' ? '🇳🇱 NL' : '🇬🇧 EN'}
          </span>
        </div>
        <div className="flex items-center gap-4">
          {messages.length > 0 && (
            <button onClick={onClearChat} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors" title="Clear">
              <Trash2 className="w-5 h-5 text-white/30 hover:text-white/60 transition-colors" />
            </button>
          )}
          <button onClick={onSettingsClick} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors" title="Voice settings">
            <Settings className="w-5 h-5 text-white/30 hover:text-white/60 transition-colors" />
          </button>
          <button onClick={onEnd} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors" title="End">
            <X className="w-5 h-5 text-white/30 hover:text-white/60 transition-colors" />
          </button>
        </div>
      </div>

      {/* ─── Central orb ─── */}
      <div className="flex-1 flex flex-col items-center justify-center relative z-10 w-full max-w-4xl px-6">
        <div className="mb-12 transition-smooth transform scale-125 md:scale-150">
          <Orb state={orbState} audioLevel={audioLevel} />
        </div>

        {status && (
          <p className="text-sm text-white/50 font-light tracking-widest mb-8 animate-fade-in uppercase">{status}</p>
        )}

        {/* Live interim transcription (while user is still speaking) */}
        {interimText && orbState === 'listening' && (
          <div className="max-w-2xl text-center mb-6 animate-fade-in">
            <p className="text-lg text-white/40 font-light italic font-serif">
              &ldquo;{interimText}
              <span className="inline-block w-[2px] h-[16px] bg-white/30 ml-1 align-middle animate-pulse" />
              &rdquo;
            </p>
          </div>
        )}

        {/* Latest assistant response */}
        {lastAssistantMsg && (
          <div className="max-w-2xl text-center animate-fade-in">
            <p className="text-xl md:text-2xl text-white/90 leading-relaxed font-serif font-light tracking-wide drop-shadow-md">
              {lastAssistantMsg.content}
              {lastAssistantMsg.isStreaming && (
                <span className="inline-block w-[2px] h-[24px] bg-white/50 ml-2 align-middle animate-pulse" />
              )}
            </p>
          </div>
        )}
      </div>

      {/* ─── Bottom ─── */}
      <div className="relative z-20 w-full max-w-3xl px-6 pb-12 flex flex-col items-center">
        {messages.length > 1 && (
          <div ref={scrollRef} className="w-full max-h-32 overflow-y-auto mb-6 space-y-3 scrollbar-thin pr-2 opacity-60 hover:opacity-100 transition-opacity">
            {messages.slice(0, -1).map((msg, idx) => (
              <div key={idx} className={`text-sm leading-relaxed flex gap-4 ${msg.role === 'user' ? 'justify-end text-white/40' : 'justify-start text-white/30'}`}>
                <div className={`max-w-[80%] ${msg.role === 'user' ? 'text-right' : 'text-left'}`}>
                  <span className="uppercase text-[9px] tracking-[0.15em] opacity-40 block mb-1">{msg.role === 'user' ? labels.you : labels.ai}</span>
                  {msg.content.length > 120 ? msg.content.slice(0, 120) + '...' : msg.content}
                </div>
              </div>
            ))}
          </div>
        )}

        {lastUserMsg && !interimText && (
          <div className="text-center max-w-xl">
            <p className="text-lg md:text-xl text-white/40 font-light italic font-serif">&ldquo;{lastUserMsg.content}&rdquo;</p>
          </div>
        )}

        {orbState === 'listening' && !status && !interimText && messages.length === 0 && (
          <p className="text-center text-sm text-white/30 font-light tracking-wider mt-4 animate-pulse">{labels.prompt}</p>
        )}
      </div>
    </div>
  )
}
