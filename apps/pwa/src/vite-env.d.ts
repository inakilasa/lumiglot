/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** "1" only in the e2e build: swaps the on-device speech model for a fake. */
  readonly VITE_FAKE_ASR?: string;
  /** e2e build only: the linked-devices relay on this machine (`http://localhost:<port>`). */
  readonly VITE_LINK_RELAY_URL?: string;
  /** "1" only in the e2e build: a Jellyfin address may also be `http://localhost:<port>` (the mock). */
  readonly VITE_JELLYFIN_TEST?: string;
}
