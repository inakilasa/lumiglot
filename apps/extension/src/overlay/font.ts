// The app's font for the box. Fonts belong to the document, not to a shadow root, and a page can forbid
// loading them (CSP): this one travels inside the script and is handed over as bytes.
import dataUrl from "@lumiglot/ui/styles/fonts/lumiglot.woff2?inline";

export const BOX_FONT = "Lumiglot";

/** Adds the font to the page while the box is there; without it the box uses the system's font. */
export function addBoxFont(doc: Document): () => void {
  try {
    const binary = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const face = new FontFace(BOX_FONT, bytes, { weight: "300 900" });
    doc.fonts.add(face);
    return () => void doc.fonts.delete(face);
  } catch {
    return () => undefined;
  }
}
