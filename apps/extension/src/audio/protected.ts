// Encrypted (DRM) media is never listened to (M8-T4). We only look: a MediaKeys object on any audio or
// video element of this page, or an `encrypted` event seen on it. Nothing about the keys or the stream
// is read. Players inside another site's frame cannot be seen from here (ADR-0013, limits).
export class ProtectedWatch {
  private seen = false;
  private readonly onEncrypted = () => {
    this.seen = true;
  };

  constructor(private readonly doc: Document) {
    // `encrypted` does not bubble: listen in the capture phase for every media element.
    doc.addEventListener("encrypted", this.onEncrypted, true);
  }

  isProtected(video: HTMLVideoElement | null): boolean {
    const media: Array<HTMLMediaElement | null> = [
      video,
      ...this.doc.querySelectorAll<HTMLMediaElement>("video, audio"),
    ];
    return this.seen || media.some((m) => m?.mediaKeys !== null && m?.mediaKeys !== undefined);
  }

  dispose(): void {
    this.doc.removeEventListener("encrypted", this.onEncrypted, true);
  }
}
