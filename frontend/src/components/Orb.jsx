import React, { useMemo } from 'react'

/**
 * Ambient orb that visualizes the assistant's state:
 * - idle:      soft warm glow, gentle breathing
 * - listening: brighter, responsive to audio level
 * - speaking:  rhythmic pulse with waveform
 * - thinking:  spinning/shimmer
 */
export default function Orb({ state = 'idle', audioLevel = 0 }) {
  const scale = state === 'listening' ? 1 + audioLevel * 0.25 : 1
  const intensity = state === 'listening' ? 0.5 + audioLevel * 0.5 : state === 'speaking' ? 0.8 : 0.4

  return (
    <div className="relative flex items-center justify-center">
      {/* Outer glow ring */}
      <div
        className={`absolute rounded-full transition-all duration-300 ${
          state === 'listening' ? 'orb-ring-pulse' : ''
        }`}
        style={{
          width: 220,
          height: 220,
          background: `radial-gradient(circle, rgba(180, 160, 120, ${intensity * 0.15}) 0%, transparent 70%)`,
          transform: `scale(${scale * 1.2})`,
        }}
      />

      {/* Middle glow */}
      <div
        className="absolute rounded-full transition-all duration-200"
        style={{
          width: 160,
          height: 160,
          background: `radial-gradient(circle, rgba(200, 175, 130, ${intensity * 0.25}) 0%, rgba(160, 140, 100, ${intensity * 0.08}) 50%, transparent 70%)`,
          transform: `scale(${scale})`,
        }}
      />

      {/* Core orb */}
      <div
        className={`relative rounded-full transition-all duration-200 ${
          state === 'idle' ? 'orb-breathe' : ''
        } ${state === 'listening' ? 'listening-glow' : ''}`}
        style={{
          width: 100,
          height: 100,
          background: `radial-gradient(circle at 35% 35%, rgba(220, 200, 160, ${0.3 + intensity * 0.3}), rgba(140, 120, 80, ${0.15 + intensity * 0.15}) 50%, rgba(80, 65, 40, 0.1) 100%)`,
          backdropFilter: 'blur(20px)',
          border: `1px solid rgba(200, 180, 140, ${0.1 + intensity * 0.15})`,
          transform: `scale(${scale})`,
        }}
      >
        {/* Inner highlight */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: 'radial-gradient(circle at 30% 30%, rgba(255, 245, 220, 0.15), transparent 60%)',
          }}
        />

        {/* Speaking waveform inside orb */}
        {state === 'speaking' && (
          <div className="absolute inset-0 flex items-center justify-center gap-[3px]">
            {[...Array(5)].map((_, i) => (
              <div
                key={i}
                className="w-[3px] rounded-full bg-warm-200/60 wave-bar"
                style={{ height: 28 }}
              />
            ))}
          </div>
        )}

        {/* Thinking spinner */}
        {state === 'thinking' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              className="w-12 h-12 rounded-full border border-warm-300/20 border-t-warm-300/60"
              style={{ animation: 'orb-rotate 1.2s linear infinite' }}
            />
          </div>
        )}
      </div>
    </div>
  )
}
