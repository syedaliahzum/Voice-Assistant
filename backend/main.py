"""
Talk To Assistant v6 — Sub-Second Voice AI
═══════════════════════════════════════════
Key optimizations:
  1. TTS WebSocket pre-connects DURING STT (overlaps ~400ms)
  2. ZERO audio buffering — each chunk sent immediately to client
  3. optimize_streaming_latency=4 (maximum speed)
  4. flush=true on punctuation forces early audio generation
  5. End-to-end timing logs

Target: speech → first audio response < 1 second
"""

import os, io, json, asyncio, base64, logging, time, re

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import httpx
import websockets
from openai import AsyncOpenAI

load_dotenv()
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), '..', '.env'))

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("v6")

# ── Keys ────────────────────────────────────────────
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
ELEVENLABS_API_KEY = os.getenv("ELEVENLABS_API_KEY", "")
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
DEFAULT_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

# ── Language configs ────────────────────────────────
LANG = {
    "en": {
        "name": "English", "whisper": "en",
        "voice": os.getenv("DEFAULT_VOICE_ID_EN", "21m00Tcm4TlvDq8ikWAM"),
        "prompt": "You are a fast, friendly voice assistant. Keep responses to 1-2 short sentences. Be concise.",
        "tts_model": "eleven_turbo_v2_5",
    },
    "nl": {
        "name": "Dutch", "whisper": "nl",
        "voice": os.getenv("DEFAULT_VOICE_ID_NL", "33TnQ4T1Fu1IUNLy4MCf"),
        "prompt": "Je bent een snelle, vriendelijke spraakassistent. Antwoord in maximaal 1-2 korte zinnen.",
        "tts_model": "eleven_multilingual_v2",
    },
}

# ── Clients ─────────────────────────────────────────
oai = AsyncOpenAI(api_key=OPENAI_API_KEY)
groq = AsyncOpenAI(api_key=GROQ_API_KEY, base_url="https://api.groq.com/openai/v1") if GROQ_API_KEY else None
hx = httpx.AsyncClient(timeout=30.0)

app = FastAPI(title="Talk To Assistant", version="6.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])


# ═════════════════════════════════════════════════════
#  STT — Groq (primary ~0.2s) or OpenAI Whisper (fallback)
# ═════════════════════════════════════════════════════
async def stt(audio: bytes, lang: str = "en") -> str:
    t0 = time.time()
    lang_code = LANG.get(lang, LANG["en"])["whisper"]

    if groq:
        try:
            f = io.BytesIO(audio); f.name = "audio.webm"
            txt = await groq.audio.transcriptions.create(
                model="whisper-large-v3", file=f,
                language=lang_code, response_format="text",
            )
            result = txt.strip()
            log.info(f"⏱️ STT[groq]: {time.time()-t0:.2f}s → \"{result[:80]}\"")
            return result
        except Exception as e:
            log.warning(f"Groq STT failed: {e}, falling back to OpenAI")

    f = io.BytesIO(audio); f.name = "audio.webm"
    txt = await oai.audio.transcriptions.create(
        model="whisper-1", file=f,
        language=lang_code, response_format="text",
    )
    result = txt.strip()
    log.info(f"⏱️ STT[openai]: {time.time()-t0:.2f}s → \"{result[:80]}\"")
    return result


# ═════════════════════════════════════════════════════
#  Noise / hallucination filter
# ═════════════════════════════════════════════════════
HALLUCINATION_PATTERNS = [
    re.compile(r"^[\s.,!?;:\-\u2013\u2014\u2026'\"]+$"),
    re.compile(r"\b(\w+)\s+\1(\s+\1){2,}\b", re.I),
    re.compile(r"[\u4e00-\u9fff\u3040-\u309f\u30a0-\u30ff]"),
    re.compile(r"(thank you for watching|subscribe|please like)", re.I),
    re.compile(r"(ladies and gentlemen|members of the)", re.I),
    re.compile(r"(bedankt voor het kijken|abonneer)", re.I),
    re.compile(r"(dames en heren|ondertitels)", re.I),
    re.compile(r"(muziek|applaus)\s*$", re.I),
    re.compile(r"^(sh+|ss+|hm+|um+|uh+|ah+|oh+|mm+|huh|psst|tsk)[\s.!?]*$", re.I),
]

def is_noise(text: str) -> bool:
    clean = re.sub(r"[.,!?;:\-'\"\s]", "", text).strip()
    if not clean or len(clean) < 3:
        return True
    for pat in HALLUCINATION_PATTERNS:
        if pat.search(text):
            return True
    return False


# ═════════════════════════════════════════════════════
#  LLM — Streaming text generation
# ═════════════════════════════════════════════════════
async def llm_stream(messages: list):
    t0 = time.time()
    first = True
    s = await oai.chat.completions.create(
        model=DEFAULT_MODEL, messages=messages,
        stream=True, max_tokens=200, temperature=0.7,
    )
    async for c in s:
        if c.choices and c.choices[0].delta.content:
            if first:
                log.info(f"⏱️ LLM first token: {time.time()-t0:.2f}s")
                first = False
            yield c.choices[0].delta.content


# ═════════════════════════════════════════════════════
#  TTS — Pre-connect + Zero-buffer streaming
# ═════════════════════════════════════════════════════
async def preconnect_tts(voice_id: str, model_id: str):
    """
    Pre-establish TTS WebSocket connection.
    Call this DURING STT to overlap connection time.
    Returns the raw websocket object.
    """
    t0 = time.time()
    uri = (
        f"wss://api.elevenlabs.io/v1/text-to-speech/{voice_id}/stream-input"
        f"?model_id={model_id}"
        f"&output_format=mp3_22050_32"
        f"&optimize_streaming_latency=4"  # 4 = maximum speed
    )
    ws = await websockets.connect(uri)

    bos = {
        "text": " ",
        "voice_settings": {
            "stability": 0.5,
            "similarity_boost": 0.8,
            "style": 0.0,
            "use_speaker_boost": True,
        },
        "xi_api_key": ELEVENLABS_API_KEY,
        "generation_config": {"chunk_length_schedule": [50]},
    }
    await ws.send(json.dumps(bos))
    log.info(f"⏱️ TTS pre-connected: {time.time()-t0:.2f}s")
    return ws


async def tts_stream(el_ws, text_queue: asyncio.Queue, client_ws: WebSocket,
                      send_lock: asyncio.Lock):
    """
    Stream TTS using a pre-connected WebSocket.
    ZERO buffering — each audio chunk is forwarded immediately.
    """
    t0 = time.time()
    first_audio_logged = False

    async def sender():
        try:
            while True:
                text = await text_queue.get()
                if text is None:
                    await el_ws.send(json.dumps({"text": ""}))
                    return
                should_flush = any(c in text for c in ".!?,;:\n")
                await el_ws.send(json.dumps({
                    "text": text,
                    "try_trigger_generation": True,
                    "flush": should_flush,
                }))
        except Exception as e:
            log.error(f"TTS sender: {e}")
            try:
                await el_ws.send(json.dumps({"text": ""}))
            except:
                pass

    async def receiver():
        nonlocal first_audio_logged
        try:
            async for raw in el_ws:
                data = json.loads(raw)

                if data.get("audio"):
                    chunk = base64.b64decode(data["audio"])

                    if not first_audio_logged:
                        log.info(f"⏱️ TTS first audio: {time.time()-t0:.2f}s ({len(chunk)}B)")
                        first_audio_logged = True

                    # ★ ZERO BUFFERING — send immediately
                    b64 = base64.b64encode(chunk).decode()
                    async with send_lock:
                        await client_ws.send_text(json.dumps({
                            "type": "audio_chunk", "data": b64,
                        }))

                if data.get("isFinal"):
                    break

        except Exception as e:
            log.error(f"TTS receiver: {e}")

    await asyncio.gather(sender(), receiver())


# ═════════════════════════════════════════════════════
#  REST endpoints
# ═════════════════════════════════════════════════════
@app.get("/")
async def root():
    return {"v": "6.0", "stt": "groq" if groq else "openai"}

@app.get("/api/voices")
async def list_voices():
    try:
        r = await hx.get("https://api.elevenlabs.io/v1/voices",
                          headers={"xi-api-key": ELEVENLABS_API_KEY})
        r.raise_for_status()
        voices = r.json().get("voices", [])
        return {"voices": [{"voice_id": v["voice_id"], "name": v["name"],
                             "category": v.get("category")} for v in voices]}
    except Exception as e:
        raise HTTPException(500, str(e))

@app.get("/api/health")
async def health():
    return {"ok": True, "model": DEFAULT_MODEL, "stt": "groq" if groq else "openai"}

@app.get("/api/languages")
async def languages():
    return {"languages": [{"code": c, "name": L["name"], "voice": L["voice"]}
                           for c, L in LANG.items()]}


# ═════════════════════════════════════════════════════
#  WebSocket — main conversation loop
# ═════════════════════════════════════════════════════
@app.websocket("/ws/conversation")
async def ws_handler(ws: WebSocket):
    await ws.accept()
    log.info("Client connected")

    lang = "en"
    cfg = LANG[lang]
    voice = cfg["voice"]
    tts_model = cfg["tts_model"]
    prompt = cfg["prompt"]
    history = [{"role": "system", "content": prompt}]
    send_lock = asyncio.Lock()

    try:
        while True:
            raw = await ws.receive_text()
            msg = json.loads(raw)
            t = msg.get("type", "")

            # ── Config ──
            if t == "config":
                if "language" in msg and msg["language"] in LANG:
                    lang = msg["language"]
                    cfg = LANG[lang]
                    voice = cfg["voice"]
                    tts_model = cfg["tts_model"]
                    prompt = cfg["prompt"]
                    history = [{"role": "system", "content": prompt}]
                if "voice_id" in msg:
                    voice = msg["voice_id"]
                await ws.send_text(json.dumps({"type": "config_ack", "language": lang}))
                continue

            # ── Clear ──
            if t == "clear":
                history = [{"role": "system", "content": prompt}]
                await ws.send_text(json.dumps({"type": "cleared"}))
                continue

            # ── Full turn ──
            user_text = ""
            t_turn = time.time()
            el_ws = None  # pre-connected TTS WebSocket

            if t == "audio":
                voice_for_turn = msg.get("voice_id", voice)

                # ★ START TTS PRE-CONNECTION IN PARALLEL WITH STT
                tts_pre_task = asyncio.create_task(
                    preconnect_tts(voice_for_turn, tts_model)
                )

                # Run STT (while TTS WS connects in background)
                try:
                    user_text = await stt(base64.b64decode(msg["data"]), lang)
                except Exception as e:
                    log.error(f"STT failed: {e}")
                    tts_pre_task.cancel()
                    await ws.send_text(json.dumps({"type": "error", "data": "Transcription failed"}))
                    continue

                # Check noise filter
                if is_noise(user_text):
                    log.info(f"Skipping noise: \"{user_text}\"")
                    tts_pre_task.cancel()
                    # Close pre-connected WS if it completed
                    if not tts_pre_task.cancelled():
                        try:
                            el = await tts_pre_task
                            await el.close()
                        except:
                            pass
                    async with send_lock:
                        await ws.send_text(json.dumps({"type": "audio_done"}))
                    continue

                # Get pre-connected TTS WS (should be ready — STT took ~0.2-0.5s)
                try:
                    el_ws = await tts_pre_task
                    log.info(f"⏱️ TTS WS ready (pre-connected during STT)")
                except Exception as e:
                    log.warning(f"TTS pre-connect failed: {e}, connecting now...")
                    try:
                        el_ws = await preconnect_tts(voice_for_turn, tts_model)
                    except Exception as e2:
                        log.error(f"TTS connect failed: {e2}")
                        await ws.send_text(json.dumps({"type": "error", "data": "TTS connection failed"}))
                        continue

                async with send_lock:
                    await ws.send_text(json.dumps({"type": "transcription", "data": user_text}))

            elif t == "text":
                user_text = msg.get("data", "").strip()
                if not user_text:
                    continue
                voice_for_turn = msg.get("voice_id", voice)
                try:
                    el_ws = await preconnect_tts(voice_for_turn, tts_model)
                except Exception as e:
                    log.error(f"TTS connect failed: {e}")
                    continue
            else:
                continue

            log.info(f"═ Turn: \"{user_text[:80]}\"")
            history.append({"role": "user", "content": user_text})

            # ── Concurrent LLM + TTS pipeline ──
            tts_queue = asyncio.Queue()
            full_response = ""

            async def run_llm():
                nonlocal full_response
                try:
                    async for chunk in llm_stream(history):
                        full_response += chunk
                        async with send_lock:
                            await ws.send_text(json.dumps({
                                "type": "text_chunk", "data": chunk,
                            }))
                        await tts_queue.put(chunk)
                except Exception as e:
                    log.error(f"LLM error: {e}")
                finally:
                    await tts_queue.put(None)

            async def run_tts():
                try:
                    await tts_stream(el_ws, tts_queue, ws, send_lock)
                except Exception as e:
                    log.error(f"TTS stream error: {e}")
                    # Drain queue to prevent deadlock
                    while True:
                        try:
                            item = text_queue.get_nowait()
                            if item is None:
                                break
                        except:
                            try:
                                item = await asyncio.wait_for(tts_queue.get(), timeout=10)
                                if item is None:
                                    break
                            except:
                                break
                finally:
                    try:
                        await el_ws.close()
                    except:
                        pass

            await asyncio.gather(run_llm(), run_tts())

            # Signal completion
            async with send_lock:
                await ws.send_text(json.dumps({"type": "text_done", "data": full_response}))
                await ws.send_text(json.dumps({"type": "audio_done"}))

            history.append({"role": "assistant", "content": full_response})
            total = time.time() - t_turn
            log.info(f"═ Turn done: {total:.2f}s ⏱️ END-TO-END")

    except WebSocketDisconnect:
        log.info("Client disconnected")
    except Exception as e:
        log.error(f"WS error: {type(e).__name__}: {e}")
        try:
            await ws.send_text(json.dumps({"type": "error", "data": str(e)}))
        except:
            pass


@app.on_event("startup")
async def startup():
    stt_engine = "Groq whisper-large-v3 (~0.2s)" if groq else "OpenAI whisper-1"
    log.info("═══════════════════════════════════════")
    log.info("  Talk To Assistant v6.0")
    log.info(f"  STT: {stt_engine}")
    log.info(f"  LLM: {DEFAULT_MODEL} (stream)")
    log.info(f"  TTS: ElevenLabs WS (pre-connect + zero-buffer)")
    log.info("═══════════════════════════════════════")

@app.on_event("shutdown")
async def shutdown():
    await hx.aclose()
