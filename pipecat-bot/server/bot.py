#
# Copyright (c) 2024–2025, Daily
#
# SPDX-License-Identifier: BSD 2-Clause License
#

"""pipecat-bot — Real-Time Voice AI, Built Entirely in Australia

Cascade pipeline, every hop onshore:
    Deepgram STT (Nova-3, AU) → AWS Bedrock (OpenAI gpt-oss) → Deepgram TTS (Aura-2, AU)

The LLM is OpenAI's *open-weight* gpt-oss running ON Amazon Bedrock in Sydney —
NOT a call to OpenAI's hosted API. Data never leaves AWS ap-southeast-2.

Two switches near the top drive the AWS Dev Days AU live demos (see ../../talk-outline.md):
  - DEMO A (latency): flip PROFILE  "sydney" <-> "virginia"  and restart
  - DEMO B (accent):  flip TTS_VOICE "aura-2-theia-en" <-> "aura-2-asteria-en"

Scaffolded with `pipecat create` (pipecat-ai 1.5.0); service specifics verified via
the Pipecat Context Hub on 2026-07-13.

Run::

    uv run bot.py            # browser test UI at http://localhost:7860 (SmallWebRTC)
    uv run bot.py -t eval    # headless, for `pipecat eval`
"""

import os

from dotenv import load_dotenv
from loguru import logger
from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.evals.transport import EvalTransportParams
from pipecat.frames.frames import LLMRunFrame
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.worker import PipelineParams, PipelineWorker
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.aggregators.llm_response_universal import (
    LLMContextAggregatorPair,
    LLMUserAggregatorParams,
)
from pipecat.runner.types import RunnerArguments
from pipecat.runner.utils import create_transport
from pipecat.services.aws.llm import AWSBedrockLLMService
from pipecat.services.deepgram.stt import DeepgramSTTService
from pipecat.services.deepgram.tts import DeepgramTTSService
from pipecat.transports.base_transport import BaseTransport, TransportParams
from pipecat.workers.runner import WorkerRunner

load_dotenv(override=True)

# --- Talk demo switches (the only things flipped live on stage) --------------
# DEMO A (latency): flip PROFILE and restart; watch the Bedrock LLM TTFB in the
# metrics log. The model ID is identical in both regions, so the only variable
# is distance — nobody can argue you swapped models.
PROFILE = "sydney"  # "sydney" (onshore) | "virginia" (trans-Pacific)
BEDROCK_REGION = {"sydney": "ap-southeast-2", "virginia": "us-east-1"}[PROFILE]

# OpenAI's open-weight gpt-oss, running ON Bedrock in-region — not api.openai.com.
# Env override wins if set; confirm the exact ID / any cross-region profile in your account.
BEDROCK_MODEL = os.getenv("AWS_BEDROCK_MODEL") or "openai.gpt-oss-120b-1:0"

# DEMO B (accent): en-AU vs the US default "aura-2-asteria-en".
TTS_VOICE = "aura-2-theia-en"

# Deepgram Australian endpoint — keeps STT + TTS onshore.
DEEPGRAM_AU = "wss://api.au.deepgram.com"


async def run_bot(transport: BaseTransport, runner_args: RunnerArguments) -> None:
    """Run the voice bot for this session.

    Args:
        transport: The transport for this session, built by ``create_transport``
            (or by hand for the dial-out/SIP production flows).
        runner_args: Runner session arguments. Carries the request ``body``
            (e.g. dial-out settings, SIP call details) and ``session_id``; the
            standard web/telephony pipelines don't need it.
    """
    logger.info("Starting bot")

    # Speech-to-Text service — onshore Deepgram endpoint, Australian English.
    stt = DeepgramSTTService(
        api_key=os.getenv("DEEPGRAM_API_KEY"),
        base_url=DEEPGRAM_AU,
        mip_opt_out=True,  # opt out of cross-border model-improvement processing
        settings=DeepgramSTTService.Settings(model="nova-3", language="en-AU"),
    )

    # Text-to-Speech service — onshore, en-AU voice (DEMO B flips TTS_VOICE).
    tts = DeepgramTTSService(
        api_key=os.getenv("DEEPGRAM_API_KEY"),
        base_url=DEEPGRAM_AU,
        mip_opt_out=True,
        settings=DeepgramTTSService.Settings(voice=TTS_VOICE),
    )

    # LLM service — OpenAI gpt-oss on Bedrock (DEMO A flips the region via PROFILE).
    llm = AWSBedrockLLMService(
        aws_region=BEDROCK_REGION,
        settings=AWSBedrockLLMService.Settings(
            model=BEDROCK_MODEL,
            system_instruction=(
                "You are a friendly Australian customer-support agent. "
                "Your responses will be spoken aloud, so avoid emojis, bullet points, "
                "or other formatting that can't be spoken. Keep replies to one or two "
                "short sentences so the conversation stays snappy."
            ),
        ),
    )

    context = LLMContext()
    user_aggregator, assistant_aggregator = LLMContextAggregatorPair(
        context,
        user_params=LLMUserAggregatorParams(
            vad_analyzer=SileroVADAnalyzer(),
        ),
    )

    # Pipeline - assembled from reusable components
    pipeline = Pipeline(
        [
            transport.input(),
            stt,
            user_aggregator,
            llm,
            tts,
            transport.output(),
            assistant_aggregator,
        ]
    )

    worker = PipelineWorker(
        pipeline,
        params=PipelineParams(
            enable_metrics=True,
            enable_usage_metrics=True,
        ),
        observers=[],
    )

    @worker.rtvi.event_handler("on_client_ready")
    async def on_client_ready(rtvi):
        # Kick off the conversation
        context.add_message(
            {"role": "developer", "content": "Start by concisely introducing yourself."}
        )
        await worker.queue_frames([LLMRunFrame()])

    @transport.event_handler("on_client_connected")
    async def on_client_connected(transport, client):
        logger.info("Client connected")

    @transport.event_handler("on_client_disconnected")
    async def on_client_disconnected(transport, client):
        logger.info("Client disconnected")
        await worker.cancel()

    runner = WorkerRunner(handle_sigint=False)

    await runner.add_workers(worker)
    await runner.run()


async def bot(runner_args: RunnerArguments):
    """Main bot entry point."""

    transport_params = {
        "webrtc": lambda: TransportParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
        ),
        # Behavioral evals: run with `-t eval` to drive this bot via `pipecat eval`.
        "eval": lambda: EvalTransportParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
        ),
    }

    transport = await create_transport(runner_args, transport_params)

    await run_bot(transport, runner_args)


if __name__ == "__main__":
    from pipecat.runner.run import main

    main()
