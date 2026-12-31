// The app's colours inside the box's shadow root. The stylesheets of packages/ui are used as text:
// the tokens move from the page's :root (not ours) to our own host element.
import film from "@lumiglot/ui/styles/film.css?raw";
import tokens from "@lumiglot/ui/styles/tokens.css?raw";

/** Only the custom properties (colours): the rest of :root is for the app's own page. */
export function colourTokens(css: string): string {
  const start = css.indexOf(":root {");
  const block = css.slice(start, css.indexOf("}", start));
  const rules = [...block.matchAll(/--c-[\w-]+\s*:[^;]+;|--focus\s*:[^;]+;/g)].map((m) => m[0]);
  return `:host {\n${rules.join("\n")}\n}`;
}

export const LOOK_CSS = `${colourTokens(tokens)}\n${film}`;
