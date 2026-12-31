import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { startLinkIfPaired } from "./link/link-runtime";
import { watchPairFragments } from "./link/pair-fragment";
import { startAppUpdates } from "./update/app-update";
import "@lumiglot/ui/styles/tokens.css";
import "@lumiglot/ui/styles/film.css";
import "@lumiglot/ui/styles/base.css";
import "@lumiglot/ui/styles/segments.css";
import "./styles/text.css";
import "./styles/shell.css";
import "./styles/player.css";
import "./styles/controls.css";
import "./styles/sheets.css";
import "./styles/panels.css";
import "./styles/screens.css";
import "./styles/lists.css";
import "./styles/cover.css";
import "./styles/catalog.css";
import "./styles/study.css";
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

startAppUpdates();
// Only a device that was paired before loads the link code and connects.
void startLinkIfPaired(() => import("./link/link-boot")).catch(() => undefined);
