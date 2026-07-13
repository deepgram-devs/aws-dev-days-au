# Speaker Outline — Real-Time Voice AI, Built Entirely in Australia

**Event:** AWS Dev Days Australia · **Speaker:** Ed Charbeneau (Deepgram)
**Audience:** AWS-focused Python builders · **Format:** live demo · **Target:** 30 min (flex 25–30)

Companion content brief: [deepgram-bedrock-au.md](deepgram-bedrock-au.md)

**Thesis (one sentence):** You can build a real-time voice agent that never leaves Australia — and it's *faster* and *easier* because everything is co-located in Sydney.

**Three points:** (1) **Onshore** — it all stays in Sydney · (2) **Fast** — because it's co-located · (3) **Easy & local** — Bedrock-native, sounds Australian.

---

## Tech stack (what the demo is built on)

Both live demos run on **one Pipecat app** — see [pipecat-bot/server/bot.py](pipecat-bot/server/bot.py) (scaffolded with `pipecat create`). Pipecat ([`pipecat-ai`](https://github.com/pipecat-ai/pipecat)) is the open-source Python framework that orchestrates the real-time pipeline: transport, VAD, interruptions, and — importantly for us — **built-in per-service metrics**.

| Layer | Component | Notes |
|---|---|---|
| Orchestration | **Pipecat** (`pipecat-ai`) | Pipeline, interruption handling, `enable_metrics=True` gives TTFB per service |
| Transport | `SmallWebRTCTransport` (browser test UI at `localhost:7860`) | Scaffold default; self-contained (no Daily/account). Also wires an `eval` transport for headless tests |
| STT | `DeepgramSTTService` → Nova-3 | `base_url="wss://api.au.deepgram.com"` keeps STT onshore |
| LLM | `AWSBedrockLLMService` → OpenAI `gpt-oss` on Bedrock | Open-weight, runs *on* Bedrock (not OpenAI's servers). `aws_region="ap-southeast-2"` — **this is the line Demo A flips** |
| TTS | `DeepgramTTSService` → Aura-2 | `voice="aura-2-theia-en"` — **this is the line Demo B flips** |

> **Why Pipecat, not the Voice Agent API, for the demo?** The Deepgram Voice Agent API (native `aws_bedrock` provider) is the batteries-included path — great for shipping fast. Pipecat is the *composable* path: you see every stage as a discrete service, so the region swap and the metrics are visible and honest on stage. Mention both; demo the one that shows the seams. (Point 3 still shows the Voice Agent API config as the "even less code" option.)

> **Sovereignty note — say this once, out loud:** the LLM is OpenAI's **open-weight `gpt-oss`** running **on Bedrock in Sydney**, not a call to `api.openai.com`. Your data never touches OpenAI's servers and never leaves `ap-southeast-2`. This is what lets you use an OpenAI model *and* keep the "nothing leaves Australia" thesis. (Bedrock added these models in Sydney in Feb 2026 — verify they're still GA in your account before you commit.)

---

## Time budget (HARD 30-min max)

Built with a **2-minute buffer**: content lands at 28:00 so any overrun still clears the hard cap.

| # | Section | Time | Running |
|---|---|---|---|
| 0 | Intro + thesis | 3:00 | 3:00 |
| 1 | **Onshore** (residency + compliance) | 5:00 | 8:00 |
| 2 | **Fast** (architecture + latency) — **LIVE DEMO** | 9:00 | 17:00 |
| 3 | **Easy & local** (Bedrock config + en-au TTS) — **LIVE DEMO** | 6:00 | 23:00 |
| 4 | Summary + CTA | 2:00 | 25:00 |
| 5 | Q&A | 3:00 | 28:00 |
| — | **Buffer** (demo recovery / overrun) | 2:00 | 30:00 |

**Cut order if you're running long (drop from the bottom first):**
1. Q&A → 1 min ("one question, then find me after") — reclaims 2 min.
2. Demo B → 60-sec pre-recorded clip instead of live swap — reclaims ~3 min.
3. Point 1 → 4 min: keep the map, compress compliance to the three bullets, no elaboration.

**Hard-cap discipline:** put a **visible countdown** on your presenter view. If you hit 17:00 and haven't started Demo A, skip the pre-demo beats and go straight to the benchmark — it's the one thing the room came for.

> **Say up front (during intro):** "Questions are welcome any time — don't wait for the end." (Per delivery best practice; keeps the room engaged.)

---

## 0 · Intro + thesis (3 min)

**Slide: title** — *Real-Time Voice AI, Built Entirely in Australia.*

**Memorize this opening (word-for-word):**
> "Show of hands — who's shipped something with a voice interface? Keep it up if any of that audio left the country to get processed. That last part is the problem I want to solve today: real-time voice AI where nothing — not the speech, not the reasoning, not the reply — ever leaves Australia. And here's the surprising bit: keeping it onshore doesn't cost you performance. It *buys* you performance."

- Set expectations: three things — it stays onshore, it's fast *because* it's onshore, and it's a few lines of config to build.
- Invite questions any time.
- 30-sec credibility: who you are, that this runs on real AU infrastructure today.

**Transition (memorize):** "Let's start with where your data actually lives."

---

## 1 · Onshore — it all stays in Sydney (5 min)

*Merges brief §2 (data residency) + §4 (compliance).*

**Slide: the map** — a single diagram, everything inside an "Australia" boundary box: `api.au.deepgram.com` + `ap-southeast-2`.

Key beats:
- Deepgram's AU endpoint does **inference *and* storage** onshore — not storage alone. Nothing leaves the country.
- Bedrock: 60+ foundation models in Sydney + AU cross-region inference profiles that keep traffic onshore.
- Together = a complete pipeline (STT → reasoning → TTS) with zero offshore data movement.
- **Don't forget the media plane.** The *processing* is onshore, but so must be the *transport* carrying the audio. The demo uses SmallWebRTC (peer-to-peer — no media server, no third-party hop). If you move to a hosted transport (Daily), you must pin its region: `geo="ap-southeast-2"` keeps the SFU in Sydney — its **default is `us-west-2` (Oregon)**, which would silently route audio offshore. (Have this ready; don't belabor it on the slide.)

**Slide: compliance, as answers not footnotes** — lead with the answer AU enterprise/gov/health buyers ask for first:
- **APP 8** — cross-border disclosure accountability addressed; personal info never crosses AU borders.
- **My Health Records Act** — all processing, including access, occurs in Australia.
- **`mip_opt_out=true`** — one parameter; no customer content accessed/processed across AU borders for any purpose.

> ⚠️ **ALIGNMENT GATE:** These are regulatory claims. Confirm exact wording with Legal/Eng before stage. Soften any absolute ("guarantees", "never") that Legal won't sign off on. Do **not** present this slide until reviewed.

**Transition (memorize):** "So it's all in Sydney. You might assume onshore means 'slower but compliant.' It's the opposite — and I can show you why."

---

## 2 · Fast — because it's co-located (9 min) · **LIVE DEMO**

*Merges brief §3 (latency) + §5 (pipeline). This is the centerpiece.*

**Slide: the Pipecat pipeline** — one `Pipeline([...])` wiring the whole loop:

```
transport.input() → DeepgramSTTService(Nova-3) → AWSBedrockLLMService(gpt-oss)
                  → DeepgramTTSService(Aura-2) → transport.output()
```

Say it plainly: "This is the entire agent — six lines of Pipecat wiring three services. Deepgram for ears and voice, an OpenAI gpt-oss model on Bedrock for the brain. Now watch what happens to latency when I move just the brain offshore."

Beats before the demo (2 min):
- Real-time conversation lives or dies on round-trip time. Every hop counts, *every turn*.
- Pipecat reports **time-to-first-byte per service** (`enable_metrics=True`), so we don't hand-wave latency — the framework prints it.
- Two topologies: Bedrock in us-east-1 (~200 ms+ trans-Pacific added *per turn*) vs. STT→Bedrock→TTS all in ap-southeast-2 (in-region hops, Aura-2 synthesis <250 ms).

### DEMO A — the co-location benchmark (5 min)

**Goal:** measurably show Sydney-local round trip vs. a trans-Pacific hop, using Pipecat's own metrics — no custom timer to distrust.

**The one line that flips** (top of [pipecat-bot/server/bot.py](pipecat-bot/server/bot.py)) — same model ID, only the region changes:
```python
PROFILE = "sydney"    # ← change to "virginia" for the offshore run
# BEDROCK_MODEL = "openai.gpt-oss-120b-1:0"  (identical in both regions)
# sydney   → aws_region="ap-southeast-2"   (onshore)
# virginia → aws_region="us-east-1"        (trans-Pacific)
```
Nice side effect: because it's the *same* gpt-oss model ID in both regions, the only variable is distance. Nobody can argue you changed the model.

**Script:**
1. Show the pipeline running with `PROFILE = "sydney"`; STT/TTS on `wss://api.au.deepgram.com`, Bedrock in `ap-southeast-2`.
2. Speak one turn. Point at Pipecat's metrics log — call out the **Bedrock LLM TTFB** (big, readable font).
3. Change `PROFILE` to `"virginia"`, restart, speak the *same* turn.
4. Put the two LLM TTFB numbers side by side. Let the gap speak. ("Same code, same question — that pause is the Pacific Ocean. Your users feel it every single turn.")

**Pre-flight checklist (rehearse this):**
- [ ] `openai.gpt-oss-120b-1:0` access enabled in **both** `ap-southeast-2` and `us-east-1` — verify in the Bedrock console before you travel (and confirm the exact model ID / any cross-region profile in your account).
- [ ] Pipecat metrics logging on-screen and legible; filter/highlight the LLM TTFB line so it's obvious.
- [ ] Terminal/log font size ≥ 24pt; numbers visible from the back row.
- [ ] The flip is editing **one variable** + restart — not live-typing config. Rehearse the restart timing (keep it under ~10s of dead air; talk over it).
- [ ] Browser mic + audio out tested through the room PA (SmallWebRTC test UI at `localhost:7860` — grant the browser mic permission; confirm the OS is routing to the room PA, not the built-in speaker).
- [ ] Backup network (phone hotspot) configured and tested; note Bedrock/Deepgram reachability on it.

> 🎬 **FALLBACK (mandatory):** Pre-record this exact benchmark as a 60–90 sec clip embedded in the slide. If Wi-Fi turns your in-region win into an awkward pause, say "conference Wi-Fi is proving my point about round-trips — here's the run from this morning" and cut to tape. Never bet the centerpiece on the venue network.

**Transition (memorize):** "Fast and onshore. Last question: how much work is this to build? Less than you'd think."

---

## 3 · Easy & local — Bedrock-native + sounds Australian (6 min) · **LIVE DEMO**

*Merges brief §1 (DX) + §6 (TTS).*

**Slide: two ways to wire the brain** — same three services, your choice of control level:
- **Pipecat (composable)** — `AWSBedrockLLMService(model=..., aws_region="ap-southeast-2")` is one node in the pipeline. Full control: swap regions, add a frame processor for RAG over Bedrock Knowledge Bases, read metrics. This is what we just demoed.
- **Deepgram Voice Agent API (managed)** — the native `aws_bedrock` provider points at a Bedrock model (here, `openai.gpt-oss-120b-1:0`) with a few lines of config; no orchestration to maintain. Show the JSON block from the brief as the "even less code" option.
- One line: "Start with the Voice Agent API to ship this afternoon; reach for Pipecat when you need to own the pipeline."

### DEMO B — hear the difference (3 min)

Same running Pipecat app — just the TTS voice changes.

**The one line that flips** (in [pipecat-bot/server/bot.py](pipecat-bot/server/bot.py)):
```python
DeepgramTTSService.Settings(voice="aura-2-asteria-en")   # US default
DeepgramTTSService.Settings(voice="aura-2-theia-en")     # ← en-AU
```

**Script:**
1. With the agent running on a default US voice (`aura-2-asteria-en`), speak a turn — let the room hear the American accent.
2. Change the `voice` setting to `aura-2-theia-en`, restart, speak the same turn.
3. Let the room hear Theia (en-au). ("Same pipeline, one word changed.")
4. One sentence: "Aussie users bounce off American-accented bots. This is a one-line fix."

Cut for the 30-min build: showing Hyperion (`aura-2-hyperion-en`) and a full multi-turn conversation. Mention Hyperion exists in one line; don't play it.

> 🎬 **FALLBACK:** Pre-record both audio clips. Audio playback through a conference PA is a common failure point — have the clips embedded and volume-tested.

**Transition (memorize):** "Onshore, fast, and a few lines of config. Here's how you start this afternoon."

---

## 4 · Summary + CTA (2 min)

**Slide: three-line recap** — Onshore · Fast because co-located · Easy & local.

**Slide: Start building (verbatim from the brief):**
1. Point your SDK at `api.au.deepgram.com`
2. Configure `aws_bedrock` with a Sydney-hosted model (e.g. `openai.gpt-oss-120b-1:0`)
3. Pick an en-au Aura-2 voice and go live

**Resources:** the demo repo ([pipecat-bot/](pipecat-bot/)) · Pipecat docs · Bedrock + Voice Agent docs · Deepgram + AWS partner page (QR code on slide → the repo).

**Closing line (memorize):**
> "Real-time voice AI, entirely in Australia — faster *because* it's onshore, not in spite of it. Come find me after; I'll help you get a benchmark running on your own AWS account."

---

## 5 · Q&A (3 min) + heckler/edge-case prep

Invite questions throughout, but hold a formal window here. Prepared answers for the likely ones:

- **"What's the real added latency to us-east-1?"** → Give the measured number from your rehearsal, not a guess. Have it on a backup slide.
- **"Does `mip_opt_out` affect model quality/features?"** → Know the exact tradeoff before stage; if unsure, "let me get you the precise answer — grab me after." (Never guess on compliance.)
- **"Can I use a different model on Bedrock?"** → Yes — in Pipecat it's the `model=` arg on `AWSBedrockLLMService`; any Bedrock model (Claude, gpt-oss, Nova, Llama, …). In the Voice Agent API it's the provider config. Nothing about the pipeline changes.
- **"Isn't using OpenAI a data-sovereignty problem?"** → Not here. `gpt-oss` is open-weight and runs *on Bedrock in Sydney* — your data never reaches OpenAI. This is the one OpenAI path that keeps everything onshore; the hosted `api.openai.com` would not.
- **"Why Pipecat instead of the Voice Agent API?"** → Control vs. convenience. Pipecat when you need to own the pipeline (custom routing, RAG, metrics, swapping any service); Voice Agent API when you want the loop managed for you. Same Deepgram + Bedrock underneath.
- **"How does this work as a real phone call, not a browser?"** → The demo uses SmallWebRTC (browser) on stage; the same scaffold swaps in Daily for web/mobile or a telephony transport (Twilio) — same pipeline, just the transport nodes change (`pipecat create --transport ...`). Defer specifics, grab them after.
- **"What about the media plane / the audio transport itself — does it stay onshore too?"** (the sharp AWS-AU question) → Yes, but it's a *separate* choice from where the AI runs. Three options: **(1) SmallWebRTC** — peer-to-peer, no media server, no third party in the audio path (what the demo uses). **(2) Daily** — hosted SFU; Daily *has* a Sydney region (`ap-southeast-2`), so set `geo="ap-southeast-2"` to keep media onshore — but note its **default is `us-west-2`/Oregon**, so unset = offshore, and the audio does transit Daily (a third party), in-region. **(3) Self-host an SFU** in your own `ap-southeast-2` — fully inside your account, most control, most ops. Honest framing: "the processing is onshore by design; keeping the *transport* onshore is a deliberate config choice, and here's how per option." (Daily holds HIPAA BAAs / EU-US DPF; confirm AU-specific residency with Daily directly.)
- **"What about cost at scale?"** → Have a rough per-minute framing ready; defer specifics to the pricing page.
- **The rant-not-a-question:** if someone hijacks with a 5-min bug story — "That's a great one to dig into — let's take it offline right after so I can do it justice, and keep us on time for everyone else." Then move on. (Rehearse this line; regaining the room is a practiced skill.)

---

## Rehearsal plan

- **Run it 3–4 times**, on the clock, out loud. Memorize *only* the opening, the transitions, and the closing — deliver the rest extemporaneously so it doesn't feel canned.
- **Full tech dress rehearsal** with the actual laptop, mic, and — critically — both demos including the fallback cut. Practice the "cut to tape" line so it's smooth, not apologetic.
- **Have a colleague simulate a heckler** and an A/V failure mid-demo.
- **Time each section**; if the body runs past 20 min, cut from point 1 first (it has the least demo value).
- If there's a **local meetup / user group** before the conference, run it there as a live rehearsal and ask for feedback.

## Pre-stage checklist

- [ ] §4 compliance wording reviewed and signed off by Legal/Eng
- [ ] `pipecat-bot/server/bot.py` runs clean on the presentation laptop (`cd pipecat-bot/server && uv sync && uv run bot.py`); browser UI loads at `localhost:7860`
- [ ] Bedrock model access enabled in **both** `ap-southeast-2` and `us-east-1`; AWS creds in env
- [ ] `DEEPGRAM_API_KEY` set; `wss://api.au.deepgram.com` reachable from the venue network
- [ ] Both live demos rehearsed end-to-end on the actual machine (including the `PROFILE` flip + restart)
- [ ] Both fallback recordings embedded in slides and volume-tested
- [ ] Backup network (hotspot) tested
- [ ] Terminal/font sizes legible from the back
- [ ] QR code on CTA slide resolves to the right pages
- [ ] Slides exported to PDF as a backup to the live app

## What to capture for the metrics report (post-talk)

Attendance vs. room capacity · Q&A/engagement count · retention (stayed to end) · session survey ratings · social mentions/hashtag · post-session follow-up (slide/recording views, people who found you after). Note the benchmark demo's measured numbers — they're reusable in a blog post and in pre-sales.
