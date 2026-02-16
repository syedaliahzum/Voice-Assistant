# Talk To Assistant

A real-time voice conversation app powered by **OpenAI** (streaming text generation) and **Eleven Labs** (speech-to-text & text-to-speech). Talk naturally with an AI assistant — your speech is transcribed, processed, and spoken back to you with low latency.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Frontend (React)                        │
│  ┌──────────┐  ┌──────────────┐  ┌────────────────────┐    │
│  │ Mic Input │  │ Chat Display │  │  Audio Playback    │    │
│  │ (WebAudio)│  │ (Streaming)  │  │  (Web Audio API)   │    │
│  └─────┬─────┘  └──────▲───────┘  └────────▲───────────┘    │
│        │               │                   │                │
│        └───────────────┼───────────────────┘                │
│                        │  WebSocket                         │
└────────────────────────┼────────────────────────────────────┘
                         │
┌────────────────────────┼────────────────────────────────────┐
│                   Backend (FastAPI)                          │
│                        │                                    │
│  ┌─────────────────────▼──────────────────────────────┐     │
│  │              WebSocket Handler                      │     │
│  │  ┌────────────┐  ┌──────────┐  ┌──────────────┐   │     │
│  │  │ Eleven Labs│  │  OpenAI  │  │ Eleven Labs  │   │     │
│  │  │    STT     │→ │ Streaming│→ │    TTS       │   │     │
│  │  │            │  │   API    │  │  (Streaming)  │   │     │
│  │  └────────────┘  └──────────┘  └──────────────┘   │     │
│  └────────────────────────────────────────────────────┘     │
└─────────────────────────────────────────────────────────────┘
```

## Features

- **Voice Input**: Record speech via microphone, transcribed by Eleven Labs STT
- **Streaming AI Responses**: OpenAI GPT-4o streams text in real-time
- **Real-Time TTS**: Text is converted to speech sentence-by-sentence for low latency
- **Text Input**: Type messages as an alternative to voice
- **Voice Selection**: Choose from Eleven Labs' voice library
- **Conversation History**: Full chat display with streaming text indicators
- **WebSocket Communication**: Real-time bidirectional data flow
- **Modern UI**: Dark theme, glass-morphism design, responsive layout

## Prerequisites

- Python 3.10+
- Node.js 18+
- OpenAI API key
- Eleven Labs API key

## Quick Start

### 1. Clone and configure

```bash
cd talktoassistant
cp .env.example .env
# Edit .env with your API keys
```

### 2. Backend setup

```bash
cd backend
python -m venv venv
source venv/bin/activate      # On Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 3. Frontend setup

```bash
cd frontend
npm install
npm run dev
```

The app will be available at **http://localhost:3000**.

## Configuration

| Variable | Description | Default |
|---|---|---|
| `OPENAI_API_KEY` | Your OpenAI API key | Required |
| `ELEVENLABS_API_KEY` | Your Eleven Labs API key | Required |
| `OPENAI_MODEL` | OpenAI model to use | `gpt-4o` |
| `DEFAULT_VOICE_ID` | Default Eleven Labs voice ID | `21m00Tcm4TlvDq8ikWAM` (Rachel) |
| `SYSTEM_PROMPT` | System prompt for the assistant | Friendly assistant prompt |

## WebSocket Protocol

### Client → Server

| Type | Payload | Description |
|---|---|---|
| `audio` | `{ data: base64, voice_id }` | Send recorded audio for transcription |
| `text` | `{ data: string, voice_id }` | Send text message directly |
| `config` | `{ voice_id, system_prompt }` | Update session configuration |
| `clear` | `{}` | Clear conversation history |

### Server → Client

| Type | Payload | Description |
|---|---|---|
| `transcription` | `{ data: string }` | Transcribed text from user audio |
| `text_chunk` | `{ data: string }` | Partial streaming text from OpenAI |
| `text_done` | `{ data: string }` | Complete response text |
| `audio_chunk` | `{ data: base64 }` | Audio chunk from TTS |
| `audio_done` | `{}` | Audio streaming complete |
| `status` | `{ data: string }` | Processing status updates |
| `error` | `{ data: string }` | Error messages |

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS, Lucide Icons, Web Audio API
- **Backend**: Python, FastAPI, WebSockets, httpx, openai SDK
- **APIs**: OpenAI GPT-4o (streaming), Eleven Labs STT/TTS
- **Communication**: WebSockets for real-time bidirectional streaming
