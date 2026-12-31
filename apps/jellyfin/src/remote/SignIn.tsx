import { useEffect, useState } from "react";
import { t } from "../shared/i18n";
import { Message } from "./Message";
import { type CodeRequest, finishCode, startCode, storedToken } from "./session";

const CHECK_MS = 2_000;

interface Props {
  /** A session the server no longer accepts: not to be tried again. */
  refused: string | null;
  onToken: (token: string) => void;
}

/** Someone who signed in to Jellyfin in another tab, or went there and came back, is in at once. */
function useWebClientSession({ refused, onToken }: Props) {
  useEffect(() => {
    const look = () => {
      const token = storedToken();
      if (token !== null && token !== refused) onToken(token);
    };
    const events = ["pageshow", "focus", "storage"] as const;
    for (const name of events) window.addEventListener(name, look);
    return () => {
      for (const name of events) window.removeEventListener(name, look);
    };
  }, [refused, onToken]);
}

export function SignIn(props: Props) {
  const { onToken } = props;
  useWebClientSession(props);
  const [request, setRequest] = useState<CodeRequest | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const start = () => {
    setProblem(null);
    startCode().then(setRequest, () => setProblem(t.codeOff));
  };
  useEffect(() => {
    if (!request) return;
    let stopped = false;
    const check = async () => {
      try {
        const token = await finishCode(request);
        if (token !== null && !stopped) onToken(token);
      } catch {
        if (stopped) return;
        setRequest(null);
        setProblem(t.codeExpired);
      }
    };
    const timer = window.setInterval(check, CHECK_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [request, onToken]);

  if (request) {
    return (
      <Message title={request.code} text={t.codeText}>
        <button type="button" className="quiet" onClick={() => setRequest(null)}>
          {t.close}
        </button>
      </Message>
    );
  }
  return (
    <Message title={t.signInTitle} text={problem ?? t.signInText}>
      <a className="main-action" href="../web/">
        {t.signInWeb}
      </a>
      <button type="button" className="quiet" onClick={start}>
        {problem ? t.tryAgain : t.signInCode}
      </button>
    </Message>
  );
}
