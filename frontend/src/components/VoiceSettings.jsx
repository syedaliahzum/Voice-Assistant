import React, { useState, useEffect } from 'react'
import { X, Play } from 'lucide-react'

export default function VoiceSettings({ isOpen, onClose, voiceId, onVoiceChange }) {
  const [voices, setVoices] = useState([])
  const [loading, setLoading] = useState(false)
  const [previewingId, setPreviewingId] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    if (isOpen && voices.length === 0) {
      fetchVoices()
    }
  }, [isOpen])

  const fetchVoices = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/voices')
      if (res.ok) {
        const data = await res.json()
        setVoices(data.voices || [])
      }
    } catch (err) {
      console.error('Failed to fetch voices:', err)
    } finally {
      setLoading(false)
    }
  }

  const playPreview = (voice) => {
    if (voice.preview_url) {
      setPreviewingId(voice.voice_id)
      const audio = new Audio(voice.preview_url)
      audio.onended = () => setPreviewingId(null)
      audio.onerror = () => setPreviewingId(null)
      audio.play()
    }
  }

  const filteredVoices = voices.filter(
    (v) =>
      v.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (v.category || '').toLowerCase().includes(searchQuery.toLowerCase())
  )

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />

      {/* Panel */}
      <div className="relative w-full max-w-md max-h-[80vh] mx-4 bg-surface-50 border border-white/[0.06] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/[0.06]">
          <div>
            <h2 className="font-serif text-xl text-white">Voice</h2>
            <p className="text-xs text-white/30 mt-1 uppercase tracking-[0.15em]">Select assistant voice</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center hover:bg-white/5 transition-colors"
          >
            <X className="w-4 h-4 text-white/40" />
          </button>
        </div>

        {/* Search */}
        <div className="px-6 py-3 border-b border-white/[0.04]">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search voices..."
            className="w-full bg-transparent border-b border-white/10 pb-2 text-sm
                       text-white placeholder-white/20 focus:outline-none focus:border-white/25
                       transition-colors"
          />
        </div>

        {/* Voice List */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-1">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border border-white/10 border-t-white/40 rounded-full animate-spin" />
            </div>
          ) : filteredVoices.length === 0 ? (
            <div className="text-center py-16 text-white/20 text-sm">
              {voices.length === 0
                ? 'No voices available. Check your API key.'
                : 'No voices match your search.'}
            </div>
          ) : (
            filteredVoices.map((voice) => (
              <button
                key={voice.voice_id}
                onClick={() => onVoiceChange(voice.voice_id)}
                className={`
                  w-full flex items-center gap-3 px-4 py-3 text-left
                  transition-all duration-300 group
                  ${voice.voice_id === voiceId
                    ? 'bg-white/[0.06] border-l-2 border-warm-400/60'
                    : 'hover:bg-white/[0.03] border-l-2 border-transparent'
                  }
                `}
              >
                <div className="flex-1 min-w-0">
                  <p className={`text-sm ${voice.voice_id === voiceId ? 'text-warm-200' : 'text-white/60 group-hover:text-white/80'} transition-colors`}>
                    {voice.name}
                  </p>
                  {voice.category && (
                    <p className="text-[11px] text-white/20 mt-0.5 uppercase tracking-wider">{voice.category}</p>
                  )}
                </div>

                {voice.voice_id === voiceId && (
                  <span className="text-[10px] uppercase tracking-[0.15em] text-warm-400/80">Active</span>
                )}

                {voice.preview_url && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      playPreview(voice)
                    }}
                    className="w-7 h-7 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    aria-label={`Preview ${voice.name}`}
                  >
                    {previewingId === voice.voice_id ? (
                      <div className="flex items-center gap-[2px] h-3">
                        {[...Array(3)].map((_, i) => (
                          <div
                            key={i}
                            className="w-[2px] bg-warm-300/60 rounded-full wave-bar"
                            style={{ height: '100%' }}
                          />
                        ))}
                      </div>
                    ) : (
                      <Play className="w-3 h-3 text-white/30" />
                    )}
                  </button>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
