// Set by wxt.config.ts: true only in the test-page and end-to-end builds.
declare const __TEST_PAGE__: boolean;
// True in the test builds that let tests look inside the overlay (open shadow root). Real builds: false.
declare const __OPEN_SHADOW__: boolean;
declare const __FAKE_CAPTURE__: boolean;
// Linked devices (M8-T5a): the app address for the pairing link, and the relay (null = the project relay).
declare const __LINK_APP_URL__: string;
declare const __LINK_RELAY_URL__: string | null;
// Files of packages/ui used as text or bytes (Vite).
declare module "*?raw" {
  const text: string;
  export default text;
}
declare module "*?inline" {
  const dataUrl: string;
  export default dataUrl;
}
