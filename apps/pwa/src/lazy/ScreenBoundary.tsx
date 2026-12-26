import { Component, type ReactNode, Suspense, useEffect, useState } from "react";
import type { Translate } from "../i18n/i18n";

/** A quick load shows nothing at all: the "Loading…" line only appears if it takes a moment. */
const SHOW_LOADING_AFTER_MS = 250;

function LoadingLine({ t }: { t: Translate }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), SHOW_LOADING_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return shown ? <p role="status">{t("link.loading")}</p> : null;
}

/** A file that could not be fetched (gone after an update, or no network) — not a bug in a screen. */
export const isChunkLoadError = (error: unknown): boolean =>
  error instanceof Error &&
  (error.name === "ChunkLoadError" ||
    /dynamically imported module|importing a module script failed|error loading dynamically/i.test(
      error.message,
    ));

export function ChunkFailed({ t, chunk = true }: { t: Translate; chunk?: boolean }) {
  return (
    <section className="chunk-failed" role="alert">
      <p>{t(chunk ? "chunk.failed" : "chunk.error")}</p>
      {/* Only the person decides to reload: a film may be open, nothing reloads by itself. */}
      <button type="button" onClick={() => window.location.reload()}>
        {t("chunk.reload")}
      </button>
    </section>
  );
}

class Catcher extends Component<
  { t: Translate; children: ReactNode },
  { failed: "chunk" | "other" | null }
> {
  override state: { failed: "chunk" | "other" | null } = { failed: null };
  static getDerivedStateFromError(error: unknown) {
    return { failed: isChunkLoadError(error) ? "chunk" : "other" };
  }
  override componentDidCatch(error: unknown) {
    console.error("Screen failed to render", error); // a real bug must not pass as a deploy problem
  }
  override render() {
    const { failed } = this.state;
    return failed ? (
      <ChunkFailed t={this.props.t} chunk={failed === "chunk"} />
    ) : (
      this.props.children
    );
  }
}

/** Suspense for a screen that loads on demand, with a clear message if its file is gone. */
export function ScreenBoundary({ t, children }: { t: Translate; children: ReactNode }) {
  return (
    <Catcher t={t}>
      <Suspense fallback={<LoadingLine t={t} />}>{children}</Suspense>
    </Catcher>
  );
}
