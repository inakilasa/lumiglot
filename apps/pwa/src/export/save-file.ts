export type SaveOutcome = "shared" | "downloaded" | "cancelled";

interface ShareApi {
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
}

const MIME = "application/x-subrip";

/**
 * Hands the file to the system share sheet when the browser accepts files (installed iPhone apps
 * often cannot download), else starts a normal download. Nothing leaves the device by itself.
 */
export async function saveTextFile(
  name: string,
  text: string,
  nav: ShareApi = navigator,
  download: (name: string, blob: Blob) => void = downloadBlob,
): Promise<SaveOutcome> {
  // Some browsers (iOS) accept only common types: try the real one, then plain text.
  for (const type of [MIME, "text/plain"]) {
    const file = new File([text], name, { type });
    if (!(nav.canShare?.({ files: [file] }) && nav.share)) continue;
    try {
      await nav.share({ files: [file], title: name });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      break; // any other refusal: download instead
    }
  }
  download(name, new Blob([text], { type: MIME }));
  return "downloaded";
}

function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
