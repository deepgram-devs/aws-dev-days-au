import { useCallback, useEffect, useState } from "react";
import {
  PipecatAppBase,
  Conversation,
  ConnectButton,
  ControlBar,
  UserAudioControl,
  VoiceVisualizer,
  ErrorCard,
  PipecatLogo,
  SpinLoader,
  usePipecatConnectionState,
  type PipecatBaseChildProps,
} from "@pipecat-ai/voice-ui-kit";
import { RTVIEvent, type PipecatMetricsData } from "@pipecat-ai/client-js";
import { useRTVIClientEvent } from "@pipecat-ai/client-react";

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

export default function App() {
  // The selected profile lives above PipecatAppBase so it can feed `connectParams`.
  // Changing it re-renders PipecatAppBase with a new body; the kit reads the current
  // connectParams at connect time, so the dropdown still drives the /start request.
  const [profileValue, setProfileValue] = useState("au");
  const profile = PROFILES.find((p) => p.value === profileValue) ?? PROFILES[0];

  return (
    <PipecatAppBase
      // The kit constructs the SmallWebRTCTransport + PipecatClient and wraps
      // children in ThemeProvider + PipecatClientProvider + bot audio output.
      transportType="smallwebrtc"
      // Lock the app to the kit's dark theme (ThemeProvider adds `.dark` to <html>).
      // disableStorage stops a previously-stored theme preference from overriding it.
      themeProps={{ defaultTheme: "dark", disableStorage: true }}
      // connectParams carries an `endpoint`, so the kit connects via
      // client.startBotAndConnect(connectParams) — the /start flow that lets the
      // dropdown selections travel in the request body (the direct /api/offer path
      // can't carry custom data).
      connectParams={{
        endpoint: BOT_START_URL,
        requestData: {
          body: {
            voice: profile.voice,
            region: profile.region,
            prompt: profile.prompt,
          },
        },
      }}
    >
      {({ client, handleConnect, handleDisconnect, error }: PipecatBaseChildProps) =>
        // PipecatAppBase creates the client in an effect, so `client` is null on the
        // first render — and in that window it renders these children WITHOUT the
        // PipecatClientProvider. Guard on `client` so our client-context hooks
        // (VoiceVisualizer, Conversation, ConnectButton, …) only mount once the
        // provider is in place.
        !client ? (
          <div style={PAGE}>
            <SpinLoader />
          </div>
        ) : (
          <VoiceUI
            profileValue={profileValue}
            onProfileChange={setProfileValue}
            handleConnect={handleConnect}
            handleDisconnect={handleDisconnect}
            error={error}
          />
        )
      }
    </PipecatAppBase>
  );
}

interface VoiceUIProps {
  profileValue: string;
  onProfileChange: (value: string) => void;
  handleConnect?: () => void | Promise<void>;
  handleDisconnect?: () => void | Promise<void>;
  error?: string | null;
}

function VoiceUI({
  profileValue,
  onProfileChange,
  handleConnect,
  handleDisconnect,
  error,
}: VoiceUIProps) {
  const { isDisconnected } = usePipecatConnectionState();

  if (error) {
    return (
      <div style={PAGE}>
        <ErrorCard error={error} title="An error occurred connecting to the agent." />
      </div>
    );
  }

  return (
    <div style={PAGE}>
      <div style={CARD}>
        <header style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <PipecatLogo height={28} />
          <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>Pipecat Voice App</h1>
        </header>

        <ControlBar>
          <UserAudioControl />
          <ConnectButton onConnect={handleConnect} onDisconnect={handleDisconnect} />
        </ControlBar>

        <label htmlFor="region-voice-select" style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "var(--color-muted-foreground)" }}>
          Region & voice
        </label>
        <select id="region-voice-select"
            value={profileValue}
            onChange={(e) => onProfileChange(e.target.value)}
            // Only editable before a session starts — once connecting/connected the
            // body is already in flight, so lock it to avoid a mismatch.
            disabled={!isDisconnected}
            style={{
              padding: "8px 10px",
              fontSize: 14,
              borderRadius: 8,
              background: "var(--color-card)",
              color: "var(--color-foreground)",
              border: "1px solid var(--color-border)",
            }}
          >
            {PROFILES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>


        {/* Waveform of the bot's voice output. Renders idle bars until audio flows. */}
        <div style={VISUALIZER}>
          <VoiceVisualizer
            participantType="bot"
            backgroundColor="transparent"
            barColor="#4ade80"
            barGap={2}
            barWidth={6}
            barMaxHeight={48}
            barOrigin="center"
            barLineCap="round"
          />
        </div>

        <MetricsPanel />

        {/* Kit conversation component: styled transcript with auto-scroll, driven by
            the client's conversation events (needs the ConversationProvider above). */}
        <div style={CONVERSATION}>
          <Conversation assistantLabel="Bot" clientLabel="You" />
        </div>


      </div>
    </div>
  );
}

// Latency panel. The bot has enable_metrics=True (server/bot.py), so it reports
// per-service metrics over RTVI. We track the latest TTFB (time to first byte) per
// processor — that's the user-perceived latency of each stage (STT / LLM / TTS).
function MetricsPanel() {
  const { isDisconnected } = usePipecatConnectionState();
  // processor name -> latest TTFB in seconds.
  const [ttfb, setTtfb] = useState<Record<string, number>>({});

  useRTVIClientEvent(
    RTVIEvent.Metrics,
    useCallback((data: PipecatMetricsData) => {
      if (!data.ttfb?.length) return;
      setTtfb((prev) => {
        const next = { ...prev };
        for (const m of data.ttfb!) next[m.processor] = m.value;
        return next;
      });
    }, [])
  );

  // Drop last session's numbers once disconnected so the panel doesn't show stale latency.
  useEffect(() => {
    if (isDisconnected) setTtfb({});
  }, [isDisconnected]);

  const rows = Object.entries(ttfb).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div style={METRICS_PANEL}>
      <div style={METRICS_HEADER}>Latency · time to first byte</div>
      {rows.length === 0 ? (
        <div style={{ fontSize: 13, color: "var(--color-muted-foreground)" }}>
          {isDisconnected
            ? "Connect and speak to see live latency."
            : "Waiting for the first response…"}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {rows.map(([processor, seconds]) => (
            <div key={processor} style={METRICS_ROW}>
              <span style={{ color: "var(--color-muted-foreground)" }}>
                {prettyProcessor(processor)}
              </span>
              <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
                {Math.round(seconds * 1000)} ms
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Processor names arrive like "AWSBedrockLLMService#0" — drop the trailing instance
// index for a cleaner label.
function prettyProcessor(name: string): string {
  return name.replace(/#\d+$/, "");
}

const PAGE: React.CSSProperties = {
  minHeight: "100vh",
  display: "flex",
  justifyContent: "center",
  alignItems: "flex-start",
  padding: "40px 16px",
  fontFamily: "sans-serif",
};

const CARD: React.CSSProperties = {
  width: "100%",
  maxWidth: 640,
  display: "flex",
  flexDirection: "column",
  gap: 16,
};

const VISUALIZER: React.CSSProperties = {
  padding: 12,
  background: "var(--color-card)",
  border: "1px solid var(--color-border)",
  borderRadius: 8,
  display: "flex",
  justifyContent: "center",
};

const CONVERSATION: React.CSSProperties = {
  height: 320,
  overflow: "hidden",
  border: "1px solid var(--color-border)",
  borderRadius: 8,
};

const METRICS_PANEL: React.CSSProperties = {
  padding: 12,
  background: "var(--color-card)",
  border: "1px solid var(--color-border)",
  borderRadius: 8,
  display: "flex",
  flexDirection: "column",
  gap: 8,
};

const METRICS_HEADER: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  textTransform: "uppercase",
  letterSpacing: 0.5,
  color: "var(--color-muted-foreground)",
};

const METRICS_ROW: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
  fontSize: 14,
};
