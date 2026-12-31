import { useCallback, useEffect, useMemo, useState } from "react";
import { t } from "../shared/i18n";
import type { Server } from "../shared/server";
import { FilmScreen } from "./FilmScreen";
import { Message } from "./Message";
import { SignIn } from "./SignIn";
import { forgetToken, signedIn, storedToken } from "./session";
import { useScreens } from "./useScreens";
import { useWords } from "./useWords";

export function App() {
  const [token, setToken] = useState(storedToken);
  const [refused, setRefused] = useState<string | null>(null);
  const server = useMemo(() => (token === null ? null : signedIn(token)), [token]);
  const signOut = useCallback(() => {
    forgetToken();
    setRefused(token);
    setToken(null);
  }, [token]);
  if (server === null) return <SignIn refused={refused} onToken={setToken} />;
  return <Remote server={server} onSignedOut={signOut} />;
}

function Remote({ server, onSignedOut }: { server: Server; onSignedOut: () => void }) {
  const { status, screens, playing } = useScreens(server);
  const words = useWords(server);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    if (status === "signedOut") onSignedOut();
  }, [status, onSignedOut]);
  const only = screens.length === 1 ? screens[0]?.id : undefined;
  const current = playing(screens.some((s) => s.id === picked) ? (picked ?? "") : (only ?? ""));
  if (current) {
    return (
      <FilmScreen
        key={current.screen.id}
        server={server}
        playing={current}
        words={words}
        offline={status === "offline"}
        onOther={screens.length > 1 ? () => setPicked(null) : null}
      />
    );
  }
  if (screens.length > 1) {
    return (
      <Message title={t.pickScreen}>
        <ul className="screens">
          {screens.map((screen) => (
            <li key={screen.id}>
              <button type="button" onClick={() => setPicked(screen.id)}>
                <strong>{screen.device}</strong>
                <span>{screen.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </Message>
    );
  }
  if (status === "loading") return null;
  if (status === "offline") return <Message title={t.offline} />;
  return <Message title={t.nothingTitle} text={t.nothingText} />;
}
