import { catalogImageUrl, type ImageWidth } from "@lumiglot/providers";
import { useState } from "react";

interface Props {
  path: string | undefined;
  width: ImageWidth;
  /** In sight at once: not left for later. */
  eager?: boolean;
}

/**
 * A picture from the catalog, always next to its title in words. Without one, or when it does not
 * load, nothing is drawn and the film's colour behind it stays.
 */
export function Picture({ path, width, eager = false }: Props) {
  const url = catalogImageUrl(path, width);
  const [failed, setFailed] = useState<string | null>(null);
  if (!url || failed === url) return null;
  return (
    <img
      src={url}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(url)}
    />
  );
}
