"""
Minimal Exotel Voicebot test - no AI, no API keys.

What it does on each call:
  1. Prints every event Exotel sends (connected, start, media, dtmf, stop)
  2. Shows a live volume bar in the terminal when your friend talks
  3. Plays your friend's voice back to them ~1 second later (echo)
  4. Saves the call audio as call_<id>.wav so you can listen afterwards

Setup:
  pip install websockets
  python echo_test.py
  ngrok http 7860
  Put wss://<ngrok-host>/ws in the Voicebot applet's URL.
"""
import asyncio
import base64
import json
import math
import wave
from array import array

from websockets.asyncio.server import serve

PORT = 7860
SAMPLE_RATE = 8000            # Exotel default: 8 kHz, 16-bit, mono, little-endian PCM
BYTES_PER_SEC = SAMPLE_RATE * 2
ECHO_DELAY_SEC = 1.0
CHUNK = 3200                  # 200 ms; Exotel wants outgoing chunks in multiples of 320 bytes


def volume_bar(pcm: bytes) -> str:
    samples = array("h", pcm)
    if not samples:
        return ""
    rms = math.sqrt(sum(s * s for s in samples) / len(samples))
    level = min(int(rms / 500), 40)
    return "#" * level


async def handle_call(ws):
    print("\n=== WebSocket connected ===")
    stream_sid = None
    recording = bytearray()
    echo_buffer = bytearray()
    wav_name = "call_unknown.wav"

    try:
        async for raw in ws:
            msg = json.loads(raw)
            event = msg.get("event")

            if event == "media":
                pcm = base64.b64decode(msg["media"]["payload"])
                recording.extend(pcm)
                echo_buffer.extend(pcm)

                bar = volume_bar(pcm)
                print(f"\rvoice |{bar:<40}|", end="", flush=True)

                # Echo: once we have >1s buffered, send audio back in 200 ms chunks
                while stream_sid and len(echo_buffer) >= ECHO_DELAY_SEC * BYTES_PER_SEC + CHUNK:
                    out = bytes(echo_buffer[:CHUNK])
                    del echo_buffer[:CHUNK]
                    await ws.send(json.dumps({
                        "event": "media",
                        "stream_sid": stream_sid,
                        "media": {"payload": base64.b64encode(out).decode()},
                    }))

            elif event == "start":
                start = msg.get("start", {})
                stream_sid = start.get("stream_sid") or msg.get("stream_sid")
                call_sid = start.get("call_sid", "unknown")
                wav_name = f"call_{call_sid}.wav"
                print(f"[start] stream_sid={stream_sid}")
                print(f"        from={start.get('from')} to={start.get('to')}")
                print(f"        format={start.get('media_format')}")
                print("Talk now - you should hear yourself ~1 second later.")

            elif event == "dtmf":
                print(f"\n[dtmf] key pressed: {msg.get('dtmf', {}).get('digit')}")

            elif event == "stop":
                print("\n[stop] call ended by Exotel")
                break

            else:
                # 'connected', 'mark', or anything new - print it so you can see the protocol
                print(f"\n[{event}] {json.dumps(msg)[:300]}")

    except Exception as e:
        print(f"\n[error] {e}")
    finally:
        if recording:
            with wave.open(wav_name, "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(SAMPLE_RATE)
                w.writeframes(bytes(recording))
            secs = len(recording) / BYTES_PER_SEC
            print(f"Saved {secs:.1f}s of audio to {wav_name}")
        print("=== WebSocket closed ===")


async def main():
    async with serve(handle_call, "0.0.0.0", PORT, max_size=None):
        print(f"Listening on ws://0.0.0.0:{PORT}  (expose with: ngrok http {PORT})")
        await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main())