// Test page script (M8-T2c): the inner frame's address comes from the query.
const inner = new URLSearchParams(location.search).get("src") ?? "./generic.html";
document.querySelector("iframe").src = globalThis.localFrameUrl(inner);
