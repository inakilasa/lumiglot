// The HTTP side of the smoke test.
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

const START_MS = 60_000;

/** A signed-in app of a Jellyfin server. */
export class Client {
  token = "";
  readonly base: string;
  readonly app: string;
  constructor(base: string, app = "smoke") {
    this.base = base;
    this.app = app;
  }

  async call(method: string, path: string, body?: unknown): Promise<Response> {
    const device = `Client="${this.app}", Device="${this.app}", DeviceId="${this.app}", Version="1"`;
    return fetch(`${this.base}/${path}`, {
      method,
      redirect: "manual",
      headers: {
        Authorization: `MediaBrowser ${device}${this.token && `, Token="${this.token}"`}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }

  async ok(method: string, path: string, body?: unknown) {
    const response = await this.call(method, path, body);
    const text = await response.text();
    assert.ok(response.ok, `${method} ${path}: ${response.status} ${text.slice(0, 200)}`);
    return /^[{[](?!Script Info)/.test(text) ? JSON.parse(text) : text;
  }

  async signIn(name: string): Promise<this> {
    const answer = await this.ok("POST", "Users/AuthenticateByName", { Username: name, Pw: name });
    this.token = answer.AccessToken;
    return this;
  }
}

export async function until<T>(what: string, look: () => Promise<T | undefined>): Promise<T> {
  const end = Date.now() + START_MS;
  while (Date.now() < end) {
    const found = await look().catch(() => undefined);
    if (found !== undefined) return found;
    await wait(500);
  }
  throw new Error(`Timed out: ${what}`);
}
