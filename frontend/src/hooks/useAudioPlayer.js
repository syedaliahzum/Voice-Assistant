import { useState, useRef, useCallback } from 'react'

/**
 * Zero-buffer audio player v6.
 *
 * Each audio chunk is played immediately as it arrives.
 * Queue-based: while one chunk plays, the next waits in line.
 * No accumulation threshold — play as soon as data arrives.
 */
export function useAudioPlayer() {
  const [isPlaying, setIsPlaying] = useState(false)
  const queueRef = useRef([])
  const playingRef = useRef(false)
  const currentRef = useRef(null)

  const b64ToUrl = useCallback((b64) => {
    const bin = atob(b64)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return URL.createObjectURL(new Blob([bytes.buffer], { type: 'audio/mpeg' }))
  }, [])

  const playNext = useCallback(() => {
    if (queueRef.current.length === 0) {
      playingRef.current = false
      setIsPlaying(false)
      return
    }

    playingRef.current = true
    setIsPlaying(true)

    const data = queueRef.current.shift()
    const url = b64ToUrl(data)
    const audio = new Audio(url)
    audio._url = url
    currentRef.current = audio

    audio.onended = () => {
      URL.revokeObjectURL(url)
      currentRef.current = null
      playNext()
    }
    audio.onerror = () => {
      URL.revokeObjectURL(url)
      currentRef.current = null
      playNext()
    }

    audio.play().catch(() => {
      currentRef.current = null
      playNext()
    })
  }, [b64ToUrl])

  // ★ ZERO BUFFER — enqueue and play immediately
  const enqueueAudio = useCallback((b64Data) => {
    queueRef.current.push(b64Data)
    if (!playingRef.current) {
      playNext()
    }
  }, [playNext])

  // Flush is now a no-op since there's no accumulation buffer
  const flush = useCallback(() => {}, [])

  const stopPlayback = useCallback(() => {
    queueRef.current = []
    if (currentRef.current) {
      currentRef.current.pause()
      if (currentRef.current._url) URL.revokeObjectURL(currentRef.current._url)
      currentRef.current = null
    }
    playingRef.current = false
    setIsPlaying(false)
  }, [])

  const clearQueue = useCallback(() => {
    queueRef.current = []
  }, [])

  return { isPlaying, enqueueAudio, flush, stopPlayback, clearQueue }
}
