"""
CallSaathi voice agent.

Phone call -> Exotel Voicebot -> this server -> OpenAI Realtime -> AI voice back to the caller.

This file only moves audio between the two WebSockets. What the agent is
told, what it asks the rules engine and what gets saved is in call_logic.py.

Run (from the repo root):
  pip install -r backend/requirements.txt
  make dev        # the Go server: rules, storage, and the app's API
  make agent      # this file
  make tunnel     # cloudflared tunnel --url http://localhost:7860
  Voicebot applet URL: wss://<tunnel-host>/ws

Settings come from the .env file in the repo root: OPENAI_API_KEY,
AGENT_API_TOKEN and SAATHI_API_URL. Never put a key in this file.
"""
import asyncio
import json
import os
import sys
from http import HTTPStatus
from pathlib import Path

from dotenv import load_dotenv
from websockets.asyncio.client import connect
from websockets.asyncio.server import serve

from call_logic import CallSession, SaathiAPI

# One secrets file for the whole project: the .env in the repo root.
ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

API_KEY = os.environ.get("OPENAI_API_KEY", "")
if not API_KEY:
    sys.exit("OPENAI_API_KEY is missing. Add OPENAI_API_KEY=sk-... to the .env file in the repo root.")

PORT = int(os.environ.get("AGENT_PORT", "7860"))
MODEL = os.environ.get("OPENAI_MODEL", "gpt-realtime-2.1")
VOICE = os.environ.get("OPENAI_VOICE", "marin")
# Turns the caller's speech into text for the call log. Set it to an empty
# value to switch transcripts of the caller off.
TRANSCRIBE_MODEL = os.environ.get("OPENAI_TRANSCRIBE_MODEL", "gpt-4o-mini-transcribe")
OPENAI_URL = f"wss://api.openai.com/v1/realtime?model={MODEL}"

API = SaathiAPI(os.environ.get("SAATHI_API_URL", "http://127.0.0.1:3000"),
                os.environ.get("AGENT_API_TOKEN", ""))


async def handle_call(exotel):
    print("\n=== Call connected ===")

    # Wait for Exotel's 'start' event, which carries the stream id we must send back.
    stream_sid, from_number = None, ""
    async for raw in exotel:
        msg = json.loads(raw)
        if msg.get("event") == "start":
            start = msg.get("start", {})
            stream_sid = start.get("stream_sid") or msg.get("stream_sid")
            from_number = start.get("from") or ""
            break
    if not stream_sid:
        return

    try:
        async with connect(
            OPENAI_URL,
            additional_headers={"Authorization": f"Bearer {API_KEY}"},
            max_size=None,
        ) as openai:
            session = CallSession(
                API,
                send_openai=lambda m: openai.send(json.dumps(m)),
                send_exotel=lambda m: exotel.send(json.dumps(m)),
                stream_sid=stream_sid,
                model=MODEL,
                voice=VOICE,
                transcribe_model=TRANSCRIBE_MODEL,
            )
            await session.begin(from_number)
            print(f"OpenAI session open ({MODEL}, voice={VOICE})")

            async def phone_to_openai():
                async for raw in exotel:
                    await session.on_exotel(json.loads(raw))
                    if session.ended:
                        return

            async def openai_to_phone():
                async for raw in openai:
                    await session.on_openai(json.loads(raw))

            async def watchdog():
                # Ends the call when the goodbye has played, or at three minutes.
                while not session.should_end():
                    await asyncio.sleep(0.2)

            tasks = [asyncio.create_task(t()) for t in (phone_to_openai, openai_to_phone, watchdog)]
            done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for t in pending:
                t.cancel()
            for t in done:
                if not t.cancelled() and t.exception():
                    print(f"\n[error] {t.exception()}")
            await session.close()

    except Exception as e:  # keep the server alive whatever one call does
        print(f"\n[error] {e}")
    finally:
        # Closing the stream hands the call back to the Exotel flow, which
        # ends it or moves on to its next step.
        await exotel.close()
        print("=== Call ended ===")


def plain_http(connection, request):
    """Answer an ordinary web request instead of failing the handshake.

    A browser, or anything else that opens the tunnel address over https,
    is not a call. Say so and carry on; only wss:// requests become calls.
    """
    if "websocket" not in request.headers.get("Upgrade", "").lower():
        print(f"[http] plain request for {request.path}: not a call (Exotel must use wss://<tunnel-host>/ws)")
        return connection.respond(
            HTTPStatus.OK,
            "CallSaathi agent is running. Calls connect here over wss://.\n",
        )
    return None


async def main():
    async with serve(
        handle_call, "0.0.0.0", PORT, max_size=None, process_request=plain_http
    ):
        print(f"CallSaathi agent listening on port {PORT}")
        print(f"  tunnel:  cloudflared tunnel --url http://localhost:{PORT}")
        print(f"  rules:   {API.base_url} ({'token set' if API.token else 'NO AGENT_API_TOKEN: calls will not be saved'})")
        await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main())
