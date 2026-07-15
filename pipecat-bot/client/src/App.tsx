import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { PipecatClient, RTVIEvent } from "@pipecat-ai/client-js";
import { SmallWebRTCTransport } from "@pipecat-ai/small-webrtc-transport";
import {
  PipecatClientAudio,
  PipecatClientProvider,
  usePipecatClient,
  usePipecatClientTransportState,
  usePipecatConversation,
  useRTVIClientEvent,
  VoiceVisualizer,
  type BotOutputText,
} from "@pipecat-ai/client-react";

// One dropdown pairs the two demo switches: DEMO A (Bedrock region) and DEMO B
// (Deepgram Aura-2 voice) always move together — AU region with the AU voice, US
// region with the US voice. Each option also carries a localized `prompt` so the
// agent's persona matches the region. region/voice must match bot.py's
// REGION_BY_PROFILE / ALLOWED_VOICES; the server appends its voice-safe guard to
// the prompt.
const PROFILES = [
  {
    value: "au",
    label: "Australia (Sydney + Theia)",
    region: "sydney",
    voice: "aura-2-theia-en",
    prompt:
      "You are a friendly Australian customer-support agent for a local company. " +
      "Speak natural Australian English with a warm, easy-going Aussie tone.",
  },
  {
    value: "us",
    label: "United States (N. Virginia + Asteria)",
    region: "virginia",
    voice: "aura-2-asteria-en",
    prompt:
      "You are a friendly American customer-support agent for a US company. " +
      "Speak natural US English with a warm, upbeat, professional tone.",
  },
];

const BOT_START_URL = "http://localhost:7860/start";

function makeClient() {
  return new PipecatClient({
    transport: new SmallWebRTCTransport(),
    enableMic: true,
  });
}

// client-react@1.7.x bundles a rolled-up duplicate of the PipecatClient class in
// its .d.ts, so TS sees the client-js instance as nominally distinct (protected
// members) from the provider's expected type. They're structurally identical at
// runtime; cast to the provider's own prop type to satisfy the compiler.
type ProviderClient = ComponentProps<typeof PipecatClientProvider>["client"];

export default function App() {
  // A fresh client (and SmallWebRTC transport) per session. Reusing one instance
  // across disconnect→reconnect leaves the transport's peer-connection/offer state
  // stale, so the reconnect's WebRTC offer is sometimes never sent. We swap in a
  // brand-new client whenever a session ends (see VoiceUI's effect).
  const [client, setClient] = useState(makeClient);
  const renewClient = useCallback(() => setClient(makeClient()), []);

  return (
    <PipecatClientProvider client={client as unknown as ProviderClient}>
      <VoiceUI onSessionEnded={renewClient} />
      {/* Headless: mounts a hidden <audio> element for the bot's voice output. */}
      <PipecatClientAudio />
    </PipecatClientProvider>
  );
}

function VoiceUI({ onSessionEnded }: { onSessionEnded: () => void }) {
  const client = usePipecatClient();
  const transportState = usePipecatClientTransportState();
  const { messages } = usePipecatConversation();

  const [profileValue, setProfileValue] = useState("au");
  const profile = PROFILES.find((p) => p.value === profileValue) ?? PROFILES[0];

  const isConnected = transportState === "ready";
  const isConnecting = ["authenticating", "connecting", "connected"].includes(transportState);
  const isDisconnecting = transportState === "disconnecting";
  const busy = isConnecting || isDisconnecting;

  useRTVIClientEvent(
    RTVIEvent.Error,
    useCallback((error) => console.error("Bot error:", error), [])
  );

  // When a session ends (clean disconnect or a failed/errored attempt), ask App
  // to swap in a fresh client so the next Connect always starts from clean state.
  const attempted = useRef(false);
  useEffect(() => {
    if (transportState === "ready" || transportState === "connecting") {
      attempted.current = true;
    } else if (
      attempted.current &&
      (transportState === "disconnected" || transportState === "error")
    ) {
      attempted.current = false;
      onSessionEnded();
    }
  }, [transportState, onSessionEnded]);

  const handleConnect = async () => {
    if (!client) return;
    attempted.current = true;
    try {
      // Use the /start flow so the dropdown selections travel in the request body
      // (SmallWebRTCRunnerArguments.body on the server). The direct /api/offer path
      // can't carry custom data.
      await client.startBotAndConnect({
        endpoint: BOT_START_URL,
        requestData: {
          body: { voice: profile.voice, region: profile.region, prompt: profile.prompt },
        },
      });
    } catch (error) {
      console.error("Failed to connect:", error);
    }
  };

  const buttonLabel = isConnected
    ? "Disconnect"
    : isDisconnecting
      ? "Disconnecting…"
      : isConnecting
        ? "Connecting…"
        : "Connect";

  return (
    <div style={{ maxWidth: 600, margin: "40px auto", fontFamily: "sans-serif" }}>
      <h1>Pipecat Voice App</h1>

      <div style={{ marginBottom: 16 }}>
        <label style={{ display: "flex", flexDirection: "column", fontSize: 12, color: "#666" }}>
          Region &amp; voice
          <select
            value={profileValue}
            onChange={(e) => setProfileValue(e.target.value)}
            disabled={isConnected || busy}
          >
            {PROFILES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div style={{ marginBottom: 16 }}>
        <button
          onClick={isConnected ? () => client?.disconnect() : handleConnect}
          disabled={busy}
        >
          {buttonLabel}
        </button>
        <span style={{ marginLeft: 12, color: "#666" }}>{transportState}</span>
      </div>

      {/* Waveform of the bot's voice output. VoiceVisualizer reads the bot's
          audio track via the client context, so it only animates once a session
          is live; before that it renders idle bars. */}
      {isConnected && (
        <div
          style={{
            marginBottom: 16,
            padding: 12,
            background: "#111",
            borderRadius: 8,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <VoiceVisualizer
            participantType="bot"
            backgroundColor="#111"
            barColor="#4ade80"
            barGap={2}
            barWidth={6}
            barMaxHeight={48}
            barOrigin="center"
            barLineCap="round"
          />
        </div>
      )}

      <ul style={{ listStyle: "none", padding: 0 }}>
        {messages.map((msg, i) => (
          <li key={i} style={{ marginBottom: 8 }}>
            <strong>{msg.role === "user" ? "You" : "Bot"}:</strong>{" "}
            {msg.parts?.map((part, j) => {
              // part.text is a ReactNode (user/plain text) or a BotOutputText
              // ({ spoken, unspoken }) for assistant messages.
              const t = part.text;
              if (t && typeof t === "object" && "spoken" in t) {
                const bo = t as BotOutputText;
                return (
                  <span key={j}>
                    {bo.spoken}
                    {bo.unspoken}
                  </span>
                );
              }
              return <span key={j}>{t as ReactNode}</span>;
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}
