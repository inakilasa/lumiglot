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
  const file = new File([text], name, { type: MIME });
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title: name });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // Any other refusal: fall back to a download.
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
