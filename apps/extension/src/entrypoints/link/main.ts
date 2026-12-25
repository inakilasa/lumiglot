// The link page (M8-T5a): pair this browser with the phone (QR or short code), see what is shared,
// stop sharing, unlink. The room secret is created and read here and in the background only.
import { buildPairLink, newRoomSecret, randomId, webRandom } from "@lumiglot/link";
import { browser } from "wxt/browser";
import { type ExtensionLink, idbLinkStorage } from "../../link/link-store";
import { type LinkStatus, linkChangedSchema, linkStatusSchema } from "../../link/page-messages";
import { pickLanguage, translator } from "../../shared/i18n";
import { bindCodeFlow } from "./code-flow";
import { drawQr } from "./qr";

const t = translator();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const storage = idbLinkStorage();
let current: ExtensionLink | null = null;
/** Unlinked from this page: the status says so until the page is opened again. */
let unlinkedHere = false;

async function ask(message: unknown): Promise<LinkStatus | null> {
  const parsed = linkStatusSchema.safeParse(
    await browser.runtime.sendMessage(message).catch(() => null),
  );
  return parsed.success ? parsed.data : null;
}

function label(): void {
  document.documentElement.lang = pickLanguage(browser.i18n.getUILanguage());
  document.title = `Lumiglot · ${t("link.title")}`;
  const texts: Array<[string, Parameters<typeof t>[0]]> = [
    ["title", "link.title"],
    ["own-devices", "link.ownDevices"],
    ["status-heading", "link.statusHeading"],
    ["qr-heading", "link.qrHeading"],
    ["qr-hint", "link.qrHint"],
    ["show-text", "link.showText"],
    ["link-label", "link.linkText"],
    ["code-heading", "link.codeHeading"],
    ["code-hint", "link.codeHint"],
    ["stop", "link.stop"],
    ["unlink-heading", "link.unlink"],
    ["unlink", "link.unlink"],
    ["unlink-question", "link.unlinkConfirm"],
    ["unlink-yes", "link.unlinkYes"],
    ["unlink-no", "link.unlinkNo"],
    ["sent", "link.sent"],
  ];
  for (const [id, key] of texts) $(id).textContent = t(key);
}

function stateText(status: LinkStatus): string {
  if (!status.paired) return t(unlinkedHere ? "link.unlinked" : "link.notPaired");
  if (status.problem) return t(`link.${status.problem}`);
  if (status.tabId === null) return t("link.paired");
  return status.phase === "linked" ? t("link.sharing") : t("link.connecting");
}

function render(status: LinkStatus | null): void {
  if (!status) return;
  $("state").textContent = stateText(status);
  const sharing = status.tabId !== null;
  $("devices").textContent = !sharing
    ? ""
    : status.devices.length > 0
      ? t("link.devices", { names: status.devices.join(", ") })
      : t("link.noDevices");
  $("stop").hidden = !sharing;
  $("unlink-section").hidden = !status.paired;
}

/** The QR and the text link carry the secret in the fragment of the app's address (ADR-0009). */
async function showLink(): Promise<void> {
  const stored = await storage.read();
  current = stored ?? {
    v: 1,
    secret: newRoomSecret(webRandom),
    deviceId: randomId(webRandom),
    label: t("link.deviceLabel"),
    pairedAt: Date.now(),
  };
  if (!stored) {
    await storage.write(current);
    await ask({ type: "link-paired" }); // the popup offers sharing from now on
  }
  // Already linked: the QR (the room's key) stays hidden until asked for, so opening this page to
  // stop sharing never shows it to whoever is looking at the screen.
  if (stored) return hideQr();
  await drawLink();
}

async function drawLink(): Promise<void> {
  if (!current) return;
  const link = await buildPairLink(__LINK_APP_URL__, current.secret);
  drawQr($("qr"), link, t("link.qrAlt"));
  $<HTMLInputElement>("link-text").value = link;
  $("qr-block").hidden = false;
  $("show-qr").hidden = true;
}

function hideQr(): void {
  $("qr").replaceChildren();
  $<HTMLInputElement>("link-text").value = "";
  $("qr-block").hidden = true;
  $("show-qr").hidden = false;
}

function bindUnlink(): void {
  const confirm = $("unlink-confirm");
  $("unlink").addEventListener("click", () => {
    confirm.hidden = false;
    $("unlink-no").focus();
  });
  $("unlink-no").addEventListener("click", () => {
    confirm.hidden = true;
    $("unlink").focus();
  });
  $("unlink-yes").addEventListener("click", async () => {
    const status = await ask({ type: "link-unlink" });
    if (!status || status.paired) {
      $("state").textContent = t("link.unlinkFailed");
      return;
    }
    current = null;
    unlinkedHere = true;
    render(status);
    $("pairing").hidden = true;
    $("qr").replaceChildren();
    $<HTMLInputElement>("link-text").value = "";
    confirm.hidden = true;
    $("relink").hidden = false;
  });
}

async function main(): Promise<void> {
  label();
  if (import.meta.env.BROWSER === "firefox") {
    $("pairing").hidden = true;
    $("state").textContent = t("link.firefox");
    return;
  }
  await showLink();
  bindCodeFlow(() => current?.secret ?? null);
  bindUnlink();
  $("show-qr").textContent = t("link.showQr");
  $("show-qr").addEventListener("click", () => void drawLink());
  $("relink").textContent = t("link.relink");
  $("relink").addEventListener("click", async () => {
    unlinkedHere = false;
    $("relink").hidden = true;
    $("pairing").hidden = false;
    await showLink(); // a new secret: the old room is left behind
    render(await ask({ type: "link-status" }));
  });
  $("stop").addEventListener("click", async () => render(await ask({ type: "link-stop" })));
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (linkChangedSchema.safeParse(raw).success) void ask({ type: "link-status" }).then(render);
  });
  render(await ask({ type: "link-status" }));
}

void main();
