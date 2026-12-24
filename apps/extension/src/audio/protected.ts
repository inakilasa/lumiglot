// Encrypted (DRM) media is never listened to (M8-T4). We only look: a MediaKeys object on the video,
// or an `encrypted` event seen on this page. Nothing about the keys or the stream is read.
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
    return (
      this.seen || (video !== null && video.mediaKeys !== null && video.mediaKeys !== undefined)
    );
  }

  dispose(): void {
    this.doc.removeEventListener("encrypted", this.onEncrypted, true);
  }
}
