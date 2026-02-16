import React from 'react'
import Orb from './Orb'

export default function HeroLanding({ onStart, isConnected }) {
  return (
    <div className="relative h-full flex flex-col items-center justify-center overflow-hidden">
      <div className="relative z-10 flex flex-col items-center max-w-4xl text-center px-6">
        {/* Orb */}
        <div className="mb-12 animate-fade-in-up">
          <Orb state="idle" />
        </div>

        {/* Heading */}
        <h1 className="font-serif text-5xl sm:text-7xl md:text-8xl font-medium tracking-tight text-white leading-[1.1] drop-shadow-lg animate-fade-in-up-delay">
          Talk to
          <br />
          <span className="italic font-light text-white/90">Assistant</span>
        </h1>

        {/* Subtitle */}
        <p className="mt-8 text-lg sm:text-xl text-white/60 leading-relaxed max-w-lg font-light tracking-wide animate-fade-in-up-delay-2">
          Experience natural conversation with AI. Speak freely, it listens and responds in real time.
        </p>

        {/* CTA Button */}
        <div className="mt-12 animate-fade-in-up-delay-2">
          <button
            onClick={onStart}
            disabled={!isConnected}
            className="
              group relative px-12 py-5 text-sm font-medium tracking-[0.2em]
              border border-white/30 rounded-full bg-white/5 text-white
              hover:bg-white hover:text-black hover:border-white
              backdrop-blur-sm transition-all duration-500 ease-out
              disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-white
              uppercase shadow-lg hover:shadow-white/20
            "
          >
            <span className="relative z-10">Start Conversation</span>
          </button>

          {!isConnected && (
            <p className="mt-4 text-xs tracking-widest text-white/30 uppercase">
              Connecting...
            </p>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="absolute bottom-8 left-0 right-0 text-center z-10">
        <p className="text-[10px] uppercase tracking-[0.3em] text-white/20">
          Powered by Sirkup
        </p>
      </div>
    </div>
  )
}
