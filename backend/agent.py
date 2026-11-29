"""
CallSaathi - AI phone agent using the OpenAI Realtime API.

Phone call -> Exotel Voicebot -> this server -> OpenAI Realtime -> AI voice back to the caller.

Setup:
  pip install websockets python-dotenv
  Put OPENAI_API_KEY=sk-... in a .env file next to this script
  python3 agent_openai.py
  cloudflared tunnel --url http://localhost:7860
  Voicebot applet URL: wss://<tunnel-host>/ws
"""
import asyncio
import base64
import json
import os
import sys
from array import array
from pathlib import Path

from dotenv import load_dotenv
from websockets.asyncio.client import connect
from websockets.asyncio.server import serve

# Load settings from .env next to this file; fall back to .env.example if .env doesn't exist.
HERE = Path(__file__).resolve().parent
for name in (".env", ".env.example"):
    if (HERE / name).exists():
        load_dotenv(HERE / name)
        print(f"Loaded settings from {name}")
        if name == ".env.example":
            print("  Warning: rename .env.example to .env so your key never gets pushed to GitHub.")
        break

API_KEY = "" # take from the .env
if not API_KEY or API_KEY.startswith("your"):
    sys.exit("OPENAI_API_KEY is missing. Add a line like OPENAI_API_KEY=sk-... to your .env file.")

PORT = 7860
MODEL = os.environ.get("OPENAI_MODEL", "gpt-realtime-2.1")
VOICE = os.environ.get("OPENAI_VOICE", "marin")
OPENAI_URL = f"wss://api.openai.com/v1/realtime?model={MODEL}"
CHUNK = 3200  # 200 ms of 8 kHz audio; Exotel wants outgoing chunks in multiples of 320 bytes

# Edit this to change how your AI behaves on calls.
SYSTEM_PROMPT = (
    "You are CallSaathi, a friendly assistant answering phone calls for the owner of this number, "
    "who is busy right now. Speak in short, natural sentences. Reply in the language the caller uses "
    "(Hindi, English, or Hinglish). Ask who is calling and why, and say the message will be passed on."
)


# ---------- audio format conversion ----------
# Exotel: 8 kHz 16-bit mono PCM. OpenAI Realtime: 24 kHz 16-bit mono PCM, both directions.

def upsample_8k_to_24k(pcm: bytes) -> bytes:
    s = array("h", pcm)
    out = array("h")
    n = len(s)
    for i in range(n):
        a = s[i]
        b = s[i + 1] if i + 1 < n else a
        out.append(a)
        out.append((2 * a + b) // 3)
        out.append((a + 2 * b) // 3)
    return out.tobytes()


class Downsample24kTo8k:
    """Averages every 3 samples; keeps leftovers between chunks."""

    def __init__(self):
        self.carry = array("h")

    def process(self, pcm: bytes) -> bytes:
        s = self.carry + array("h", pcm)
        usable = len(s) - len(s) % 3
        out = array("h", [(s[i] + s[i + 1] + s[i + 2]) // 3 for i in range(0, usable, 3)])
        self.carry = s[usable:]
        return out.tobytes()


# ---------- call handling ----------

async def handle_call(exotel):
    print("\n=== Call connected ===")

    # Wait for Exotel's 'start' event, which carries the stream id we must send back.
    stream_sid = None
    async for raw in exotel:
        msg = json.loads(raw)
        if msg.get("event") == "start":
            start = msg.get("start", {})
            stream_sid = start.get("stream_sid") or msg.get("stream_sid")
            print(f"From {start.get('from')} -> {start.get('to')}")
            break
    if not stream_sid:
        return

    async def send_to_phone(pcm: bytes):
        await exotel.send(json.dumps({
            "event": "media",
            "stream_sid": stream_sid,
            "media": {"payload": base64.b64encode(pcm).decode()},
        }))

    try:
        async with connect(
            OPENAI_URL,
            additional_headers={"Authorization": f"Bearer {API_KEY}"},
            max_size=None,
        ) as openai:
            # Configure the session: instructions, audio formats, voice, and automatic turn-taking.
            await openai.send(json.dumps({
                "type": "session.update",
                "session": {
                    "type": "realtime",
                    "model": MODEL,
                    "instructions": SYSTEM_PROMPT,
                    "output_modalities": ["audio"],
                    "audio": {
                        "input": {
                            "format": {"type": "audio/pcm", "rate": 24000},
                            "turn_detection": {"type": "server_vad"},
                        },
                        "output": {
                            "format": {"type": "audio/pcm", "rate": 24000},
                            "voice": VOICE,
                        },
                    },
                },
            }))
            # Make the AI speak first.
            await openai.send(json.dumps({
                "type": "response.create",
                "response": {"instructions": "Greet the caller briefly and ask how you can help."},
            }))
            print(f"OpenAI session open ({MODEL}, voice={VOICE})")

            async def phone_to_openai():
                async for raw in exotel:
                    msg = json.loads(raw)
                    event = msg.get("event")
                    if event == "media":
                        pcm = base64.b64decode(msg["media"]["payload"])
                        await openai.send(json.dumps({
                            "type": "input_audio_buffer.append",
                            "audio": base64.b64encode(upsample_8k_to_24k(pcm)).decode(),
                        }))
                    elif event == "stop":
                        print("\n[caller hung up]")
                        return

            async def openai_to_phone():
                out_buf = bytearray()
                down = Downsample24kTo8k()
                async for raw in openai:
                    ev = json.loads(raw)
                    t = ev.get("type")

                    if t == "response.output_audio.delta":
                        out_buf.extend(down.process(base64.b64decode(ev["delta"])))
                        while len(out_buf) >= CHUNK:
                            await send_to_phone(bytes(out_buf[:CHUNK]))
                            del out_buf[:CHUNK]

                    elif t == "response.output_audio.done" and out_buf:
                        out_buf.extend(b"\x00" * (-len(out_buf) % 320))  # pad tail to 320 bytes
                        await send_to_phone(bytes(out_buf))
                        out_buf.clear()

                    elif t == "input_audio_buffer.speech_started":
                        # Caller started talking: stop the AI's audio on the phone immediately.
                        # (OpenAI cancels its own response automatically with server_vad.)
                        out_buf.clear()
                        await exotel.send(json.dumps({"event": "clear", "stream_sid": stream_sid}))
                        print("\n[caller speaking]", end="", flush=True)

                    elif t == "response.output_audio_transcript.delta":
                        print(ev.get("delta", ""), end="", flush=True)

                    elif t == "response.created":
                        print("\nAI: ", end="", flush=True)

                    elif t == "error":
                        print(f"\n[openai error] {ev.get('error')}")

            tasks = [asyncio.create_task(phone_to_openai()), asyncio.create_task(openai_to_phone())]
            done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for t in pending:
                t.cancel()
            for t in done:
                if t.exception():
                    print(f"\n[error] {t.exception()}")

    except Exception as e:
        print(f"\n[error] {e}")
    finally:
        print("\n=== Call ended ===")


async def main():
    async with serve(handle_call, "0.0.0.0", PORT, max_size=None):
        print(f"CallSaathi (OpenAI) listening on port {PORT}  (tunnel: cloudflared tunnel --url http://localhost:{PORT})")
        await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main())