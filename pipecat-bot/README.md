# pipecat-bot — Real-Time Voice AI, Built Entirely in Australia

The live demo for the AWS Dev Days AU talk. A Pipecat cascade voice agent that runs every hop onshore:

```
Deepgram STT (Nova-3, AU) → AWS Bedrock (OpenAI gpt-oss) → Deepgram TTS (Aura-2, AU)
```

The LLM is OpenAI's **open-weight `gpt-oss`** running **on Amazon Bedrock in Sydney** — not a call to OpenAI's hosted API. Data never leaves AWS `ap-southeast-2`, so the sovereignty story holds. STT/TTS point at `wss://api.au.deepgram.com` with `mip_opt_out=True`.

Talk materials: [../talk-outline.md](../talk-outline.md) · [../deepgram-bedrock-au.md](../deepgram-bedrock-au.md). Agent-building guidance: [AGENTS.md](AGENTS.md) / [GETTING_STARTED.md](GETTING_STARTED.md).

## Configuration

- **Bot Type**: Web
- **Transport(s)**: SmallWebRTC (browser test UI at `http://localhost:7860`) + `eval`
- **Pipeline**: Cascade
  - **STT**: Deepgram (Nova-3, en-AU, AU endpoint)
  - **LLM**: AWS Bedrock (`openai.gpt-oss-120b-1:0`)
  - **TTS**: Deepgram (Aura-2, en-AU voice)

> **Before you present**: in the Bedrock console → *Model access*, enable `openai.gpt-oss-120b-1:0` in **both** `ap-southeast-2` and `us-east-1` (Demo A needs both). Confirm the exact model ID in your account — some regions require a cross-region inference profile.

> **Transport & the media plane.** Keeping *processing* onshore isn't enough — the transport carrying the audio must be too, and that's a separate choice. This demo uses **SmallWebRTC** (peer-to-peer, no media server, no third-party hop). If you swap to **Daily** for production, pin its region — `geo="ap-southeast-2"` (Sydney); its **default is `us-west-2`/Oregon**, so unset means audio routes offshore. For full control, self-host an SFU in your own `ap-southeast-2`.

## Live demos

Both are driven by a single **Region & voice** dropdown in the [client](client/) UI — pick **Australia** (Sydney + Theia) or **United States** (N. Virginia + Asteria), click Connect, talk; to switch, disconnect and reconnect. Region, voice, **and the agent's persona** move together (AU region ↔ AU voice ↔ Aussie persona, US ↔ US ↔ American persona), so one toggle runs the whole stack — including how the agent talks — onshore vs offshore. Each option carries a localized `prompt`; the server appends its fixed voice-safe formatting guard so TTS never reads markup. The selection travels to the bot in the `/start` request body (`SmallWebRTCRunnerArguments.body`); the `DEFAULT_*` constants in [server/bot.py](server/bot.py) are the fallback if you connect without the client (e.g. the prebuilt UI or evals). Pipecat prints **time-to-first-byte per service** to the log; the `AWSBedrockLLMService` TTFB is the benchmark number.

**Demo A — co-location benchmark (latency):**
1. Connect on **Australia**. Speak a turn; note the Bedrock LLM TTFB.
2. Disconnect, switch to **United States**, reconnect, speak the same turn.
3. Compare the two TTFB numbers — the delta is the trans-Pacific round trip, **per turn**. Same model ID both regions, so distance is the only variable (the voice change doesn't touch the LLM TTFB).

**Demo B — accent swap:** the same toggle changes the voice audibly — **Australia** speaks with the en-AU voice (Theia), **United States** with the US voice (Asteria).

**The managed alternative:** this uses Pipecat (composable — every stage is a service you control). The Deepgram **Voice Agent API** with the native `aws_bedrock` provider does the same loop with less code when you don't need per-stage control (talk point 3).

## Setup

### Server

1. **Navigate to server directory**:

   ```bash
   cd server
   ```

2. **Install dependencies**:

   ```bash
   uv sync
   ```

3. **Configure environment variables**:

   ```bash
   cp .env.example .env
   # Edit .env and add your API keys
   ```

4. **Run the bot**:

   ```bash
   uv run bot.py
   ```

   The runner serves every transport; the caller selects which one (a web/mobile
   client picks its transport when it connects; a telephony provider connects to
   `/ws`).

### Client

A minimal React front end (Vite + the Pipecat React SDK, no component library) lives in
[client/](client/). It connects over SmallWebRTC and exposes the two demo switches as dropdowns.

1. **Install and run** (in a second terminal, with the server already running):

   ```bash
   cd client
   npm install
   npm run dev
   ```

2. Open the printed URL (default `http://localhost:5173`), pick **Australia** or **United States**
   from the **Region & voice** dropdown, click **Connect**, and allow microphone access. The client
   posts your selection to the bot at `http://localhost:7860/start`.

## Testing with evals

This project includes behavioral evals: scripted conversations that drive the bot headless — no live call needed. Starter scenarios live in `server/evals/`; edit them as your bot takes shape and copy them to add more.

From `server/`, run the bot with the eval transport, then drive scenarios against it from a second terminal (the bot stays up across runs):

```bash
uv run bot.py -t eval
# In another terminal:
uv run pipecat eval run evals/starter_text.yaml -v    # fast text-mode check
uv run pipecat eval run evals/starter_audio.yaml -v   # full audio round trip (local models, no API keys)
```

`eval:` criteria are scored by a judge LLM — a local Ollama by default (`ollama pull gemma2:9b`). The comments in the scenario files cover the schema and how to use an OpenAI judge instead.

## Project Structure

```
pipecat-bot/
├── server/              # Python bot server
│   ├── bot.py           # Main bot implementation
│   ├── evals/           # Behavioral eval scenarios
│   ├── pyproject.toml   # Python dependencies
│   ├── .env.example     # Environment variables template
│   ├── .env             # Your API keys (git-ignored)
│   ├── Dockerfile       # Container image for Pipecat Cloud
│   └── pcc-deploy.toml  # Pipecat Cloud deployment config
├── client/              # Minimal React front end (Vite + Pipecat React SDK)
│   ├── src/main.tsx     # Client + provider + audio output
│   ├── src/App.tsx      # Connect button, transcript, region/voice dropdown
│   └── package.json     # npm dependencies
├── .gitignore           # Git ignore patterns
└── README.md            # This file
```

## Deploying to Pipecat Cloud

This project is configured for deployment to Pipecat Cloud. You can learn how to deploy to Pipecat Cloud in the [Pipecat Quickstart Guide](https://docs.pipecat.ai/getting-started/quickstart#step-2-deploy-to-production).

Refer to the [Pipecat Cloud Documentation](https://docs.pipecat.ai/deployment/pipecat-cloud/introduction) to learn more about configuring, deploying, and managing your agents in Pipecat Cloud.

## Provenance

Scaffolded with `pipecat create` (pipecat-ai 1.5.0). The demo-specific edits in `server/bot.py` (AU endpoints, `gpt-oss` on Bedrock, `mip_opt_out`, the `PROFILE`/`TTS_VOICE` switches) were verified against pipecat 1.5.0 (repo @ commit `17ce1e91`) via the Pipecat Context Hub on 2026-07-13. Pin `pipecat-ai==1.5.0` (or newer, re-verified) once tested on the presentation laptop.

## Learn More

- [Pipecat Documentation](https://docs.pipecat.ai/)
- [Pipecat GitHub](https://github.com/pipecat-ai/pipecat)
- [Pipecat Examples](https://github.com/pipecat-ai/pipecat-examples)
- [Discord Community](https://discord.gg/pipecat)