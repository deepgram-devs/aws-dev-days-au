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

Two switches drive the AWS Dev Days AU live demos (see ../../talk-outline.md). They are
normally chosen per connection from the client dropdowns (../client) and arrive via
runner_args.body; the DEFAULT_* constants near the top are the fallback:
  - DEMO A (latency): region  "sydney" <-> "virginia" — moves BOTH the AWS
    Bedrock region and the Deepgram endpoint together, so every hop (STT / LLM /
    TTS) stays in-region: "sydney" = AU end-to-end, "virginia" = US end-to-end.
  - DEMO B (accent):  voice   "aura-2-theia-en" <-> "aura-2-asteria-en"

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

# --- Talk demo switches (now driven from the client dropdowns) ---------------
# Both demos are selected in the browser per connection (see ../client). The bot
# reads the choice from runner_args.body and falls back to the DEFAULT_* below
# when it's absent (e.g. the eval transport) or unrecognized. You can still flip
# the defaults here and restart to demo without the client.
#
# DEMO A (latency): region. The model ID is identical in both regions, so the
# only variable is distance — watch the Bedrock LLM TTFB in the metrics log.
# The profile drives BOTH the AWS Bedrock region and the Deepgram endpoint
# together, so every hop (STT / LLM / TTS) stays in the selected region: AU
# selection → Sydney + AU Deepgram; US selection → N. Virginia + US Deepgram.
REGION_BY_PROFILE = {"sydney": "ap-southeast-2", "virginia": "us-east-1"}
# Deepgram regional endpoints (same API key / SDK, only the base URL changes).
# "sydney" → AU endpoint (onshore, AWS ap-southeast-2); "virginia" → US default
# global endpoint. Keyed by the same profile as REGION_BY_PROFILE so the two
# always move together.
DEEPGRAM_URL_BY_PROFILE = {
    "sydney": "wss://api.au.deepgram.com",
    "virginia": "wss://api.deepgram.com",
}
DEFAULT_PROFILE = "sydney"  # "sydney" (onshore) | "virginia" (trans-Pacific)

# DEMO B (accent): en-AU "aura-2-theia-en" vs the US "aura-2-asteria-en".
ALLOWED_VOICES = {"aura-2-theia-en", "aura-2-asteria-en"}
DEFAULT_VOICE = "aura-2-theia-en"

# Localized persona: the client sends a "prompt" per dropdown option so the agent
# matches the region (Aussie vs American). The voice-safe formatting/brevity guard
# is always appended on top so TTS never reads markup aloud (AGENTS.md rule).
DEFAULT_PERSONA = "You are a friendly Australian customer-support agent."
VOICE_SAFE_GUARD = (
    "Your responses will be spoken aloud, so avoid emojis, bullet points, "
    "or other formatting that can't be spoken. Keep replies to one or two "
    "short sentences so the conversation stays snappy."
)
MAX_PERSONA_LEN = 2000

# OpenAI's open-weight gpt-oss, running ON Bedrock in-region — not api.openai.com.
# Env override wins if set; confirm the exact ID / any cross-region profile in your account.
BEDROCK_MODEL = os.getenv("AWS_BEDROCK_MODEL") or "openai.gpt-oss-120b-1:0"


async def run_bot(
    transport: BaseTransport,
    runner_args: RunnerArguments,
    voice: str,
    region: str,
    deepgram_url: str,
    system_instruction: str,
) -> None:
    """Run the voice bot for this session.

    Args:
        transport: The transport for this session, built by ``create_transport``
            (or by hand for the dial-out/SIP production flows).
        runner_args: Runner session arguments. Carries the request ``body``
            (e.g. dial-out settings, SIP call details) and ``session_id``; the
            standard web/telephony pipelines don't need it.
        voice: Deepgram Aura-2 voice ID for this session (DEMO B).
        region: AWS region for the Bedrock LLM this session (DEMO A).
        deepgram_url: Deepgram regional endpoint for STT + TTS this session
            (DEMO A) — moves with ``region`` so all hops stay in-region.
        system_instruction: Localized persona plus the voice-safe guard.
    """
    logger.info(f"Starting bot (region={region}, voice={voice}, deepgram_url={deepgram_url})")

    # Speech-to-Text service — regional Deepgram endpoint (DEMO A), Australian English.
    stt = DeepgramSTTService(
        api_key=os.getenv("DEEPGRAM_API_KEY"),
        base_url=deepgram_url,
        mip_opt_out=True,  # opt out of cross-border model-improvement processing
        settings=DeepgramSTTService.Settings(model="nova-3", language="en-AU"),
    )

    # Text-to-Speech service — regional endpoint (DEMO A), per-session voice (DEMO B).
    tts = DeepgramTTSService(
        api_key=os.getenv("DEEPGRAM_API_KEY"),
        base_url=deepgram_url,
        mip_opt_out=True,
        settings=DeepgramTTSService.Settings(voice=voice),
    )

    # LLM service — OpenAI gpt-oss on Bedrock (DEMO A: per-session region).
    llm = AWSBedrockLLMService(
        aws_region=region,
        settings=AWSBedrockLLMService.Settings(
            model=BEDROCK_MODEL,
            system_instruction=system_instruction,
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

    # Per-session demo selections come from the client dropdowns via the /start
    # request body (SmallWebRTCRunnerArguments.body); fall back to defaults when
    # absent (e.g. the eval transport) or unrecognized.
    body = getattr(runner_args, "body", None) or {}
    profile = body.get("region") if body.get("region") in REGION_BY_PROFILE else DEFAULT_PROFILE
    voice = body.get("voice") if body.get("voice") in ALLOWED_VOICES else DEFAULT_VOICE
    region = REGION_BY_PROFILE[profile]
    deepgram_url = DEEPGRAM_URL_BY_PROFILE[profile]

    # Localized persona from the client, else the default; always append the
    # voice-safe guard so it can't be dropped.
    prompt = body.get("prompt")
    persona = prompt.strip() if isinstance(prompt, str) and prompt.strip() else DEFAULT_PERSONA
    persona = persona[:MAX_PERSONA_LEN]
    system_instruction = f"{persona}\n\n{VOICE_SAFE_GUARD}"
    logger.info(
        f"Session config → profile={profile} region={region} "
        f"deepgram_url={deepgram_url} voice={voice} persona={persona!r}"
    )

    transport = await create_transport(runner_args, transport_params)

    await run_bot(transport, runner_args, voice, region, deepgram_url, system_instruction)


if __name__ == "__main__":
    from pipecat.runner.run import main

    main()
