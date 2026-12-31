import { createRoot } from "react-dom/client";
import { uiLanguage } from "../shared/i18n";
import { App } from "./App";
import "./remote.css";

document.documentElement.lang = uiLanguage;
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
