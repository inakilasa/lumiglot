import { x25519Supported } from "@lumiglot/link";
import { useEffect, useState } from "react";

/** Whether short-code linking works here: X25519 really tried once (null while checking). */
export function useCodeSupport(): boolean | null {
  const [supported, setSupported] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void x25519Supported().then((ok) => live && setSupported(ok));
    return () => {
      live = false;
    };
  }, []);
  return supported;
}
