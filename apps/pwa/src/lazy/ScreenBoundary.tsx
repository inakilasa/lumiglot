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

export function ChunkFailed({ t }: { t: Translate }) {
  return (
    <section className="chunk-failed" role="alert">
      <p>{t("chunk.failed")}</p>
      {/* Only the person decides to reload: a film may be open, nothing reloads by itself. */}
      <button type="button" onClick={() => window.location.reload()}>
        {t("chunk.reload")}
      </button>
    </section>
  );
}

class Catcher extends Component<{ t: Translate; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <ChunkFailed t={this.props.t} /> : this.props.children;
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
