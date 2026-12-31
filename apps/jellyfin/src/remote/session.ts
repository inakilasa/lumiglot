// Who is using this phone: the session of Jellyfin's web client if there is one, else a Quick
// Connect code. No password is ever typed here.
import { z } from "zod";
import { connect, type Server, tokenHeader, webClientToken } from "../shared/server";

const TOKEN_KEY = "lumiglot.token";
const DEVICE_KEY = "lumiglot.device";
const TOKEN = /^[0-9a-f]{16,128}$/i;

export function storedToken(): string | null {
  const own = localStorage.getItem(TOKEN_KEY);
  if (own !== null && TOKEN.test(own)) return own;
  const shared = webClientToken();
  return shared !== null && TOKEN.test(shared) ? shared : null;
}

export const forgetToken = (): void => localStorage.removeItem(TOKEN_KEY);

/** Whether this phone came in with a code. The web client's session is Jellyfin's to close. */
export const hasOwnToken = (): boolean => localStorage.getItem(TOKEN_KEY) !== null;

/** Ends this phone's session on the server too; here it is forgotten even if that fails. */
export async function disconnect(server: Server): Promise<void> {
  await server.send("Sessions/Logout").catch(() => undefined);
  forgetToken();
  window.location.reload();
}

export const signedIn = (token: string): Server => connect(() => tokenHeader(token));

function deviceId(): string {
  const stored = localStorage.getItem(DEVICE_KEY);
  if (stored) return stored;
  // crypto.randomUUID does not exist on http pages, which most home servers are.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(DEVICE_KEY, id);
  return id;
}

const anonymous = connect(
  () => `MediaBrowser Client="Lumiglot", Device="Mando", DeviceId="${deviceId()}", Version="1"`,
);

const requestSchema = z.object({ Secret: z.string(), Code: z.string() });
const stateSchema = z.object({ Authenticated: z.boolean() });
const signInSchema = z.object({ AccessToken: z.string().regex(TOKEN) });

export interface CodeRequest {
  code: string;
  secret: string;
}

export async function startCode(): Promise<CodeRequest> {
  const { Code, Secret } = await anonymous.post("QuickConnect/Initiate", {}, requestSchema);
  return { code: Code, secret: Secret };
}

/** The token once the code was accepted on another device, or null while it was not. */
export async function finishCode({ secret }: CodeRequest): Promise<string | null> {
  const path = `QuickConnect/Connect?secret=${encodeURIComponent(secret)}`;
  if (!(await anonymous.get(path, stateSchema)).Authenticated) return null;
  const body = { Secret: secret };
  const answer = await anonymous.post("Users/AuthenticateWithQuickConnect", body, signInSchema);
  localStorage.setItem(TOKEN_KEY, answer.AccessToken);
  return answer.AccessToken;
}
