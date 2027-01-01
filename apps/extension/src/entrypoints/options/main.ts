// The options page: subtitle settings and the words you saved (count, export, delete).
import { CEFR_LEVELS, parseBackup } from "@lumiglot/core";
import { browser } from "wxt/browser";
import { pickLanguage, translator } from "../../shared/i18n";
import { buildBackup, clearSaved, readSaved, SAVED_KEY } from "../../shared/saved";
import {
  levelIn,
  levelKeyOf,
  patchSettings,
  readSettings,
  type Settings,
  settingsSchema,
} from "../../shared/settings";
import { bindModePicker } from "../../ui/mode-picker";

const t = translator();
// The page language follows the interface language (screen readers pick the voice from it).
document.documentElement.lang = pickLanguage(browser.i18n.getUILanguage());
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const NATIVE_LANGS: ReadonlyArray<[string, string]> = [
  ["es", "Español"],
  ["en", "English"],
  ["fr", "Français"],
  ["de", "Deutsch"],
  ["it", "Italiano"],
  ["pt", "Português"],
  ["ca", "Català"],
];

function labelPage() {
  $("title").textContent = t("options.title");
  $("subtitles-title").textContent = t("options.subtitles");
  $("level-label").textContent = t("popup.level");
  $("level-fr-label").textContent = t("options.levelFr");
  $("level-it-label").textContent = t("options.levelIt");
  $("level-es-label").textContent = t("options.levelEs");
  $("native-label").textContent = t("options.nativeLang");
  $("pause-label").textContent = t("options.pauseOnWord");
  $("saved-title").textContent = t("options.saved");
  $("export").textContent = t("options.export");
  $("export-hint").textContent = t("options.exportHint");
  $("delete").textContent = t("options.delete");
  $("confirm-yes").textContent = t("options.deleteYes");
  $("confirm-no").textContent = t("options.deleteNo");
}

/** One level for each language Lumiglot explains. */
const LEVELS: ReadonlyArray<[id: string, lang: string]> = [
  ["level", "en"],
  ["level-fr", "fr"],
  ["level-it", "it"],
  ["level-es", "es"],
];
function bindLevel(id: string, lang: string, settings: Settings) {
  const select = $<HTMLSelectElement>(id);
  for (const value of CEFR_LEVELS) select.add(new Option(value, value));
  select.value = levelIn(settings, lang);
  select.addEventListener("change", () => {
    const level = settingsSchema.shape.level.parse(select.value);
    void patchSettings({ [levelKeyOf(lang)]: level });
  });
}

async function bindSettings() {
  const showMode = bindModePicker($("mode"), t);
  const native = $<HTMLSelectElement>("native");
  const pause = $<HTMLInputElement>("pause");
  for (const [value, name] of NATIVE_LANGS) native.add(new Option(name, value));
  const settings = await readSettings();
  showMode(settings.mode);
  for (const [id, lang] of LEVELS) bindLevel(id, lang, settings);
  native.value = settings.nativeLang;
  pause.checked = settings.pauseOnWord;
  native.addEventListener(
    "change",
    () => void patchSettings({ nativeLang: settingsSchema.shape.nativeLang.parse(native.value) }),
  );
  pause.addEventListener("change", () => void patchSettings({ pauseOnWord: pause.checked }));
}

async function showCount(): Promise<number> {
  const count = (await readSaved()).length;
  $("saved-count").textContent = t("options.savedCount", { n: count });
  $<HTMLButtonElement>("export").disabled = count === 0;
  $<HTMLButtonElement>("delete").disabled = count === 0;
  return count;
}

async function exportWords() {
  const items = await readSaved();
  const backup = buildBackup(items);
  try {
    parseBackup(backup); // the file must be one the app accepts
  } catch {
    $("message").textContent = t("options.exportFailed");
    return;
  }
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `lumiglot-saved-words-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  $("message").textContent = t("options.exported", { n: items.length });
}

function bindSaved() {
  const confirm = $("confirm");
  $("export").addEventListener("click", () => void exportWords());
  $("delete").addEventListener("click", async () => {
    $("confirm-text").textContent = t("options.deleteConfirm", { n: await showCount() });
    confirm.hidden = false;
    $("confirm-no").focus();
  });
  $("confirm-no").addEventListener("click", () => {
    confirm.hidden = true;
    $("delete").focus();
  });
  $("confirm-yes").addEventListener("click", async () => {
    await clearSaved();
    confirm.hidden = true;
    await showCount();
    $("message").textContent = t("options.deleted");
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && SAVED_KEY in changes) void showCount();
  });
}

async function main() {
  labelPage();
  await bindSettings();
  bindSaved();
  await showCount();
}

void main();
