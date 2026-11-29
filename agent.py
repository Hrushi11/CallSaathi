"""
AI phone agent: Exotel streams the call audio here over a WebSocket,
Sarvam does speech-to-text -> LLM -> text-to-speech, audio goes back to the caller.

Run:   python agent.py --transport exotel
Then:  ngrok http 7860   and put wss://<ngrok-host>/ws in Exotel's Voicebot applet.
"""
import os

from dotenv import load_dotenv
from loguru import logger

from pipecat.frames.frames import LLMRunFrame
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.worker import PipelineParams, PipelineWorker
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.aggregators.llm_response_universal import LLMContextAggregatorPair
from pipecat.runner.types import RunnerArguments
from pipecat.runner.utils import create_transport
from pipecat.services.sarvam.llm import SarvamLLMService
from pipecat.services.sarvam.stt import SarvamSTTService
from pipecat.services.sarvam.tts import SarvamTTSService
from pipecat.transports.websocket.fastapi import FastAPIWebsocketParams
from pipecat.workers.runner import WorkerRunner

load_dotenv(override=True)

SAMPLE_RATE = 8000  # Exotel's default stream rate; change all at once if you use ?sample-rate=
API_KEY = os.getenv("SARVAM_API_KEY")

# Edit this to change how your assistant behaves on calls.
SYSTEM_PROMPT = (
    "You are answering phone calls on behalf of the owner of this number, who is unavailable. "
    "Be polite and brief. Ask the caller's name and the reason for the call, "
    "and tell them the message will be passed on."
)


async def bot(runner_args: RunnerArguments):
    # Detects Exotel's handshake and sets up the right audio serializer.
    transport = await create_transport(
        runner_args,
        {"exotel": lambda: FastAPIWebsocketParams(audio_in_enabled=True, audio_out_enabled=True)},
    )

    stt = SarvamSTTService(
        api_key=API_KEY,
        settings=SarvamSTTService.Settings(
            language="unknown",  # auto-detect Hindi/English/Tamil/etc. per sentence
            vad_signals=True,    # lets Sarvam decide when the caller stopped talking
        ),
    )
    llm = SarvamLLMService(
        api_key=API_KEY,
        settings=SarvamLLMService.Settings(model="sarvam-105b"),
    )
    tts = SarvamTTSService(
        api_key=API_KEY,
        settings=SarvamTTSService.Settings(
            model="bulbul:v4-flash",
            voice="simran_en_customer",
            language="en-IN",
        ),
        sample_rate=SAMPLE_RATE,
    )

    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    context = LLMContext(messages)
    aggregator = LLMContextAggregatorPair(context)

    pipeline = Pipeline([
        transport.input(),     # caller audio in
        stt,
        aggregator.user(),
        llm,
        tts,
        transport.output(),    # AI audio out
        aggregator.assistant(),
    ])

    worker = PipelineWorker(
        pipeline,
        params=PipelineParams(audio_in_sample_rate=SAMPLE_RATE, audio_out_sample_rate=SAMPLE_RATE),
    )
    runner = WorkerRunner(handle_sigint=runner_args.handle_sigint)
    await runner.add_workers(worker)

    @transport.event_handler("on_client_connected")
    async def on_connected(transport, client):
        logger.info("Call started")
        messages.append({"role": "system", "content": "Greet the caller now."})
        await worker.queue_frames([LLMRunFrame()])

    @transport.event_handler("on_client_disconnected")
    async def on_disconnected(transport, client):
        logger.info("Call ended")
        # Save the transcript so you can read what callers said.
        with open("call_log.txt", "a", encoding="utf-8") as f:
            for m in context.get_messages():
                if m.get("role") in ("user", "assistant"):
                    f.write(f"{m['role']}: {m.get('content')}\n")
            f.write("-" * 40 + "\n")
        await runner.cancel()

    await runner.run()


if __name__ == "__main__":
    from pipecat.runner.run import main
    main()
