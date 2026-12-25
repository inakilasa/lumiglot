import { registerSW } from "virtual:pwa-register";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { startLinkIfPaired } from "./link/link-runtime";
import { watchPairFragments } from "./link/pair-fragment";
import "./styles.css";
import "./a11y.css";

// Before anything renders: a pairing secret in the address must leave the address bar at once.
watchPairFragments(window);

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerSW({ immediate: true });
// Only a device that was paired before loads the link code and connects.
void startLinkIfPaired(() => import("./link/link-boot")).catch(() => undefined);
