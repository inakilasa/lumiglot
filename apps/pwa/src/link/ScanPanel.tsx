import { useEffect, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import type { PairLinkError } from "./pair-link";
import { type CameraProblem, cameraProblemOf } from "./pairing-flow";
import { openCamera, qrReader, stopCamera } from "./qr-camera";

const READ_EVERY_MS = 250;

interface Props {
  error: PairLinkError | null;
  t: Translate;
  onText: (text: string) => void;
  onCameraFailed: (problem: CameraProblem) => void;
  onCancel: () => void;
}

/** Mounted only after the user tapped "Scan": that tap is what opens the camera. */
export function ScanPanel({ error, t, onText, onCameraFailed, onCancel }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const handlers = useRef({ onText, onCameraFailed });
  handlers.current = { onText, onCameraFailed };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    let last = "";
    const start = async () => {
      try {
        stream = await openCamera();
        if (!live || !video.current) return stopCamera(stream);
        video.current.srcObject = stream;
        await video.current.play();
        const read = await qrReader();
        setStarted(true);
        const loop = async () => {
          if (!live || !video.current) return;
          const text = await read(video.current).catch(() => null);
          if (live && text && text !== last) {
            last = text;
            handlers.current.onText(text);
          }
          if (live) timer = setTimeout(() => void loop(), READ_EVERY_MS);
        };
        void loop();
      } catch (failure) {
        if (live) handlers.current.onCameraFailed(cameraProblemOf(failure));
      }
    };
    void start();
    return () => {
      live = false;
      clearTimeout(timer);
      stopCamera(stream);
    };
  }, []);

  return (
    <section className="link-panel" aria-labelledby="link-scan-title">
      <h3 id="link-scan-title" ref={title} tabIndex={-1}>
        {t("link.scan.title")}
      </h3>
      <video
        ref={video}
        className="link-video"
        muted
        playsInline
        aria-label={t("link.scan.video")}
      />
      {!started && <p role="status">{t("link.scan.starting")}</p>}
      {error && (
        <p role="alert" className="feedback error">
          {t(`link.error.${error}`)}
        </p>
      )}
      <p className="hint">{t("link.scan.privacy")}</p>
      <button type="button" onClick={onCancel}>
        {t("link.scan.stop")}
      </button>
    </section>
  );
}
