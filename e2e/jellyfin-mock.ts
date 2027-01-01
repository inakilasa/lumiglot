// A tiny Jellyfin stand-in for the e2e (ADR-0017): only the endpoints Lumiglot calls, with the
// server's CORS answer. Never a real server. The e2e build accepts http://localhost addresses.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

const USER = "0123456789abcdef0123456789abcdef";
const TOKEN = "mocktoken0123456789";
const SECRET = "a".repeat(64);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization,content-type",
  "Access-Control-Allow-Methods": "GET,POST",
};

export interface MockJellyfin {
  url: string;
  /** Requests received, as "METHOD /path" (no query). */
  calls: string[];
  /** Authorization headers seen on token calls. */
  authHeaders: string[];
  state: { positionMs: number; at: number; paused: boolean; obeys: boolean; approved: boolean };
  close(): Promise<void>;
}

function session(state: MockJellyfin["state"]) {
  const positionMs = state.paused ? state.positionMs : state.positionMs + (Date.now() - state.at);
  return {
    Id: "session1",
    UserId: USER,
    DeviceName: "Salón",
    Client: "Jellyfin Web",
    SupportsMediaControl: true,
    LastPlaybackCheckIn: new Date().toISOString(),
    NowPlayingItem: {
      Id: "0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f",
      Type: "Movie",
      Name: "The Matrix",
      ProductionYear: 1999,
      ProviderIds: { Tmdb: "603" },
    },
    PlayState: {
      PositionTicks: Math.round(positionMs) * 10_000,
      IsPaused: state.paused,
      CanSeek: true,
    },
  };
}

function command(state: MockJellyfin["state"], name: string) {
  if (!state.obeys) return;
  if (name === "Pause" && !state.paused) {
    state.positionMs += Date.now() - state.at;
    state.paused = true;
  }
  if (name === "Unpause" && state.paused) {
    state.at = Date.now();
    state.paused = false;
  }
}

function answer(mock: MockJellyfin, req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", mock.url);
  const route = `${req.method} ${url.pathname}`;
  if (req.method === "OPTIONS") return res.writeHead(204, CORS).end();
  mock.calls.push(route);
  const json = (body: unknown) =>
    res.writeHead(200, { ...CORS, "Content-Type": "application/json" }).end(JSON.stringify(body));
  const auth = req.headers.authorization ?? "";
  const authed = auth.includes(`Token="${TOKEN}"`);
  if (authed) mock.authHeaders.push(auth);
  const now = new Date().toISOString();
  if (route === "GET /System/Info/Public") return json({ ServerName: "Casa", Id: "mock" });
  if (route === "GET /System/Time") return json({ ReceiveTime: now, RespondTime: now });
  if (route === "GET /QuickConnect/Enabled") return json(true);
  if (route === "POST /QuickConnect/Initiate") return json({ Secret: SECRET, Code: "123456" });
  if (route === "GET /QuickConnect/Connect") return json({ Authenticated: mock.state.approved });
  if (route === "POST /Users/AuthenticateWithQuickConnect") {
    return json({ AccessToken: TOKEN, User: { Id: USER }, ServerId: "mock" });
  }
  if (!authed) return res.writeHead(401, CORS).end();
  if (route === "GET /Sessions") return json([session(mock.state)]);
  if (route === "POST /Sessions/Logout") return res.writeHead(204, CORS).end();
  if (route === "POST /Lumiglot/Screens/session1/View") return res.writeHead(204, CORS).end();
  const playing = /^POST \/Sessions\/session1\/Playing\/(\w+)$/.exec(route);
  if (playing?.[1]) {
    command(mock.state, playing[1]);
    return res.writeHead(204, CORS).end();
  }
  res.writeHead(404, CORS).end();
}

export function startMockJellyfin(): Promise<MockJellyfin> {
  return new Promise((resolve) => {
    let server: Server;
    const mock: MockJellyfin = {
      url: "",
      calls: [],
      authHeaders: [],
      state: { positionMs: 10_500, at: Date.now(), paused: false, obeys: true, approved: false },
      close: () => new Promise((done) => server.close(() => done())),
    };
    server = createServer((req, res) => answer(mock, req, res));
    server.listen(0, "localhost", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      mock.url = `http://localhost:${port}`;
      resolve(mock);
    });
  });
}
