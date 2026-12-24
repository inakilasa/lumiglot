// A style rule we add to the page (to hide a player's own subtitle text while our box shows the line)
// and take away again. A constructable stylesheet is not blocked by a page's style rules.

/** Adds `css` to the page; returns what removes it. */
export function addPageStyle(doc: Document, css: string): () => void {
  const win = doc.defaultView;
  if (win && "adoptedStyleSheets" in doc) {
    try {
      const sheet = new win.CSSStyleSheet();
      sheet.replaceSync(css);
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
      return () => {
        try {
          doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== sheet);
        } catch {
          sheet.replaceSync(""); // cannot unlist it: an empty sheet hides nothing
        }
      };
    } catch {
      // fall through to a <style> element
    }
  }
  const style = doc.createElement("style");
  style.textContent = css;
  (doc.head ?? doc.documentElement).append(style);
  return () => style.remove();
}
