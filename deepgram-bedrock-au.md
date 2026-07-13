# Real-Time Voice AI, Built Entirely in Australia

**Deepgram × Amazon Bedrock · Australian Edition**

Six things Python developers should know before building voice agents on Bedrock.

*Ed Charbeneau · Deepgram · July 2026*

---

## 1. Bedrock Is Native in the Voice Agent API

*Developer experience*

The built-in `aws_bedrock` provider type means an OpenAI `gpt-oss` model — or any Bedrock model — becomes the agent's brain with a few lines of configuration. No proxy glue code, no webhook relay, no custom orchestration layer to maintain.

Because `gpt-oss` is *open-weight* and runs on Bedrock itself, "using OpenAI" here never means calling OpenAI's servers — inference stays in `ap-southeast-2`.

A proxy-server path exists for advanced cases: custom routing, RAG over Bedrock Knowledge Bases, or multi-model pipelines. Works directly with the Deepgram Python SDK.

```json
"think": {
  "provider": {
    "type": "aws_bedrock",
    "model": "openai.gpt-oss-120b-1:0",
    "region": "ap-southeast-2"
  },
  "prompt": "You are a helpful Aussie support agent."
}
```

---

## 2. Everything Runs in Sydney

*Data residency*

Deepgram's AU endpoint performs inference **and** storage on Australian infrastructure — AWS ap-southeast-2. Not storage alone: nothing leaves the country. Amazon Bedrock offers 60+ foundation models in Sydney, plus AU cross-region inference profiles that keep traffic onshore.

Together they form a complete voice AI pipeline — speech-to-text, reasoning, and text-to-speech — with zero offshore data movement.

| | |
|---|---|
| `api.au.deepgram.com` | Deepgram's dedicated Australian endpoint |
| `ap-southeast-2` | AWS Sydney region hosting the full stack |
| 60+ models | Bedrock foundation models available in Sydney |

---

## 3. The Co-Location Latency Win

*Performance*

Real-time conversation lives or dies on round-trip time. Keep every hop inside Sydney.

**Pipeline bouncing to us-east-1 (~200 ms+ added):** trans-Pacific round trip on every turn of the conversation, awkward pauses users immediately notice, and offshore processing complicates compliance.

**STT → Bedrock → TTS, all in Sydney (in-region hops):** Deepgram and Bedrock co-located in ap-southeast-2, Aura-2 TTS synthesis in under 250 ms, and a great spot for a live benchmark demo.

---

## 4. Compliance Is the Headline, Not the Footnote

*Trust & regulation*

Australian enterprise, government, and healthcare buyers ask about data handling first. Lead with the answers.

**APP 8 — Australian Privacy Principles.** Cross-border disclosure accountability is fully addressed — personal information in customer content never crosses Australian borders.

**My Health Records Act.** Deepgram supports Australia's strictest frameworks, where all processing activities — including access — must occur in Australia.

**`mip_opt_out=true`.** One API parameter guarantees no customer content is accessed or processed across Australian borders for any purpose.

---

## 5. The Pipeline, End to End

*Python architecture*

**Caller audio** (websockets) → **Deepgram STT** (Nova family) → **Amazon Bedrock** (boto3 · Converse) → **Deepgram TTS** (Aura-2) → **Caller** (audio reply)

Three ways to wire it, in increasing order of control:

- **Voice Agent API** — let Deepgram orchestrate the whole loop; native `aws_bedrock` provider, least code.
- **Pipecat** (`pipecat-ai`) — the open-source Python framework that composes the pipeline: `DeepgramSTTService` → `AWSBedrockLLMService` → `DeepgramTTSService`, with built-in VAD, interruptions, and per-service latency metrics. Point STT/TTS at `wss://api.au.deepgram.com` and set `aws_region="ap-southeast-2"` to keep every hop onshore.
- **Raw SDK** — stream over websockets into Deepgram STT, route transcripts to Bedrock via boto3 (Converse) for reasoning or RAG with Knowledge Bases, synthesize with Deepgram TTS.

Use cases that resonate locally: contact centres, healthcare scribing, appointment scheduling, agent assist, and automated summarisation.

---

## 6. Sound Australian Out of the Box

*Text-to-speech*

Aussie users notice — and bounce off — American-accented bots. Aura-2 ships native en-au voices, and switching is a one-line config change.

**Theia** (`aura-2-theia-en`) — feminine · adult · en-au. Expressive, polite, sincere — suited to informative roles.

**Hyperion** (`aura-2-hyperion-en`) — masculine · adult · en-au. Caring, warm, empathetic — suited to interview-style dialogue.

```python
response = deepgram.speak.rest.v("1").stream_memory(
    text, options=SpeakOptions(model="aura-2-theia-en")
)
```

---

## Start Building: A Sovereign Voice Agent, in an Afternoon

1. Point your SDK at `api.au.deepgram.com`
2. Configure `aws_bedrock` with a Sydney-hosted model (e.g. `openai.gpt-oss-120b-1:0`)
3. Pick an en-au Aura-2 voice and go live

**Resources:** [Bedrock + Voice Agent docs](https://developers.deepgram.com/docs/amazon-bedrock-and-deepgram-voice-agent) · [Deepgram + AWS](https://deepgram.com/partners/aws)
