// Test pages only: a frame's address from the query may name just our own local pages (never a
// javascript: address or any other site). The host is taken from this list, not from the query.
const HOSTS = ["127.0.0.1", "localhost", "other.test", "www.netflix.com"];

globalThis.localFrameUrl = (raw) => {
  const asked = new URL(raw, location.href);
  const host = HOSTS.find((known) => known === asked.hostname);
  if (asked.protocol !== "http:" || !host) return "about:blank";
  return `${location.protocol}//${host}:4180/${asked.pathname.slice(1)}${asked.search}`;
};
