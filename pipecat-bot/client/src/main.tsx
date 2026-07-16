import ReactDOM from "react-dom/client";
import App from "./App";
// voice-ui-kit ships a prebuilt Tailwind stylesheet with its design tokens and
// component styles. Our app isn't a Tailwind project, so we import the compiled
// CSS directly rather than running the kit's source through our own Tailwind.
import "@pipecat-ai/voice-ui-kit/styles.css";
// App base styles (dark page background, native control color-scheme). Must come
// after the kit CSS so it can reference the kit's --color-* theme variables.
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
