# Real-Time Voice AI, Built Entirely in Australia

Talk materials and the live demo for the **AWS Dev Days Australia** session
*"Real-Time Voice AI, Built Entirely in Australia"* — **Deepgram × Amazon Bedrock**.

The thesis: you can build a real-time voice agent that never leaves Australia — and
it's *faster* and *easier* because every hop is co-located in Sydney.

```
Deepgram STT (Nova-3, AU) → AWS Bedrock (OpenAI gpt-oss) → Deepgram TTS (Aura-2, AU)
```

The LLM is OpenAI's **open-weight `gpt-oss`** running **on Amazon Bedrock in Sydney** —
not a call to OpenAI's hosted API. Data never leaves AWS `ap-southeast-2`; STT/TTS point at
`wss://api.au.deepgram.com` with `mip_opt_out=True`. That's the whole sovereignty story.

## What's in here

| Path | What it is |
|---|---|
| [pipecat-bot/](pipecat-bot/) | The live demo — a Pipecat cascade voice agent (Python server + React client). **Start here to run it.** |
| [talk-outline.md](talk-outline.md) | Speaker outline: thesis, tech stack, time budget, and the two live demos, section by section. |
| [deepgram-bedrock-au.md](deepgram-bedrock-au.md) | Companion content brief — the six talking points (Bedrock-native, data residency, latency, compliance, architecture, en-AU voices). |

## The two live demos

Both run on the **one** Pipecat app in [pipecat-bot/](pipecat-bot/), driven by a single
**Region & voice** dropdown in the client UI:

- **Demo A — co-location benchmark (latency).** Switch the region between **Australia**
  (Sydney) and **United States** (N. Virginia) and compare the Bedrock LLM time-to-first-byte.
  Same model ID both regions, so the delta is purely the trans-Pacific round trip, *per turn*.
- **Demo B — accent swap.** The same toggle changes the Aura-2 voice audibly —
  **Australia** speaks with the en-AU voice (Theia), **United States** with the US voice (Asteria).

## Running the demo

Full setup, prerequisites, and the demo-day checklist are in
**[pipecat-bot/README.md](pipecat-bot/README.md)**. The short version:

```bash
# Server (terminal 1)
cd pipecat-bot/server
uv sync
cp .env.example .env          # add your Deepgram + AWS Bedrock keys
uv run bot.py                 # browser test UI at http://localhost:7860

# Client (terminal 2)
cd pipecat-bot/client
npm install
npm run dev                   # open the printed URL (default http://localhost:5173)
```

Then pick **Australia** or **United States** from the **Region & voice** dropdown, click
**Connect**, allow microphone access, and talk. To switch regions/voices, disconnect and reconnect.

> **Before you present:** in the Bedrock console → *Model access*, enable
> `openai.gpt-oss-120b-1:0` in **both** `ap-southeast-2` and `us-east-1` (Demo A needs both).
> See [pipecat-bot/README.md](pipecat-bot/README.md) for the full pre-flight notes, including
> the transport/media-plane caveat and headless eval testing.

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** — Python package manager for the server.
- **Node.js** — for the React client.
- A **Deepgram** API key enabled for `api.au.deepgram.com`.
- **AWS Bedrock** access (bearer token or IAM credentials) with `gpt-oss` model access enabled.

## Learn more

- [Bedrock + Deepgram Voice Agent docs](https://developers.deepgram.com/docs/amazon-bedrock-and-deepgram-voice-agent)
- [Deepgram + AWS](https://deepgram.com/partners/aws)
- [Pipecat Documentation](https://docs.pipecat.ai/)

## Build your own

Ready to build a sovereign voice agent of your own? **[Sign up for a free Deepgram API key →](https://console.deepgram.com/signup)** and point your SDK at `api.au.deepgram.com` to keep every hop onshore.
