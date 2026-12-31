// Tries the packed plugin in real Jellyfin servers: node smoke.ts <folder with the zips> [image tag…].
// Needs Docker. Each server is new, has two users and one small film, and is removed at the end.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const [folder, ...tags] = process.argv.slice(2);
if (!folder) throw new Error("Usage: smoke.ts <folder with the zips> [image tag…]");
const zips = readdirSync(folder).filter((name) => name.endsWith(".zip"));
const TAGS = tags.length > 0 ? tags : ["10.11.11", "12.4"];
const START_MS = 60_000;
const FILM = "Harbour Lights (2024)";
const SRT = {
  en: "1\n00:00:01,000 --> 00:00:03,000\nThe dusty lantern.\n",
  es: "1\n00:00:01,000 --> 00:00:03,000\nEl farol polvoriento.\n",
};

const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8" }).trim();

function startServer(tag: string): string {
  const zip = zips.find((name) => name.endsWith(tag.startsWith("12") ? ".12.zip" : ".11.zip"));
  assert.ok(zip, `no zip for ${tag}`);
  const id = docker("create", "-p", "127.0.0.1::8096", `jellyfin/jellyfin:${tag}`);
  docker("start", id);
  docker("cp", resolve(folder ?? "", zip), `${id}:/tmp/plugin.zip`);
  const dir = `/media/films/${FILM}`;
  const subtitles = Object.entries(SRT).map(([lang, text]) => {
    const quoted = text.replaceAll("\n", "\\n");
    return `printf '${quoted}' > "${dir}/${FILM}.${lang}.srt"`;
  });
  const script = [
    `mkdir -p "${dir}" /config/plugins/Lumiglot`,
    ...subtitles,
    `/usr/lib/jellyfin-ffmpeg/ffmpeg -v error -f lavfi -i testsrc=s=160x90:d=10:r=5 "${dir}/${FILM}.mkv"`,
  ].join(" && ");
  docker("exec", id, "sh", "-c", script);
  // The image has no unzip.
  execFileSync("python3", ["-m", "zipfile", "-e", resolve(folder ?? "", zip), `/tmp/${id}`]);
  docker("cp", `/tmp/${id}/.`, `${id}:/config/plugins/Lumiglot/`);
  docker("restart", "-t", "5", id);
  return id;
}

class Client {
  token = "";
  readonly base: string;
  constructor(base: string) {
    this.base = base;
  }

  async call(method: string, path: string, body?: unknown): Promise<Response> {
    const device = `Client="smoke", Device="smoke", DeviceId="smoke", Version="1"`;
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
    return text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text;
  }

  async signIn(name: string): Promise<this> {
    const answer = await this.ok("POST", "Users/AuthenticateByName", { Username: name, Pw: name });
    this.token = answer.AccessToken;
    return this;
  }
}

async function until<T>(what: string, look: () => Promise<T | undefined>): Promise<T> {
  const end = Date.now() + START_MS;
  while (Date.now() < end) {
    const found = await look().catch(() => undefined);
    if (found !== undefined) return found;
    await wait(500);
  }
  throw new Error(`Timed out: ${what}`);
}

async function setUp(base: string) {
  const admin = new Client(base);
  await until("server start", async () => {
    await admin.ok("GET", "Startup/Configuration");
    return admin.ok("GET", "Startup/User");
  });
  await admin.ok("POST", "Startup/User", { Name: "ana", Password: "ana" });
  await admin.ok("POST", "Startup/Complete");
  await admin.signIn("ana");
  const query = "name=Films&collectionType=movies&paths=/media/films&refreshLibrary=true";
  await admin.ok("POST", `Library/VirtualFolders?${query}`, { LibraryOptions: {} });
  const film: string = await until("film in the library", async () => {
    const list = await admin.ok(
      "GET",
      "Items?recursive=true&includeItemTypes=Movie&fields=MediaStreams",
    );
    if (list.Items.length === 0) {
      // A scan asked for while the server is still starting may find nothing: ask again.
      await admin.ok("POST", "Library/Refresh");
      await wait(3_000);
    }
    return list.Items[0]?.MediaStreams.length >= 3 ? list.Items[0].Id : undefined;
  });
  const addUser = async (name: string, policy: object) => {
    const user = await admin.ok("POST", "Users/New", { Name: name, Password: name });
    await admin.ok("POST", `Users/${user.Id}/Policy`, { ...user.Policy, ...policy });
    return new Client(base).signIn(name);
  };
  const guest = await addUser("leo", { EnableAllFolders: false, EnabledFolders: [] });
  const viewer = await addUser("eva", { EnableSubtitleManagement: false });
  return { admin, film, guest, viewer };
}

async function check(base: string): Promise<void> {
  const { admin, film, guest, viewer } = await setUp(base);
  assert.match(await admin.ok("GET", "web/"), /Lumiglot\/assets\/overlay\.js/);
  const stranger = new Client(base);
  assert.equal((await stranger.call("GET", "Lumiglot")).status, 302);
  assert.match(await stranger.ok("GET", "Lumiglot/"), /remote\.js/);
  for (const path of ["Lumiglot/Screens", "Lumiglot/Words", `Lumiglot/Films/${film}`]) {
    assert.equal((await stranger.call("GET", path)).status, 401, path);
  }

  const [line] = (await admin.ok("GET", `Lumiglot/Films/${film}`)).lines;
  assert.equal(line.native, "El farol polvoriento.");
  assert.deepEqual(
    line.words.map((word: { key: string }) => word.key),
    ["dusty", "lantern"],
  );
  assert.equal((await guest.call("GET", `Lumiglot/Films/${film}`)).status, 404);
  assert.equal((await guest.call("POST", `Lumiglot/Films/${film}/Tracks`, {})).status, 404);

  assert.equal((await viewer.call("GET", `Lumiglot/Films/${film}`)).status, 200);
  assert.equal((await viewer.call("POST", `Lumiglot/Films/${film}/Tracks`, {})).status, 403);

  const tracks = await admin.ok("POST", `Lumiglot/Films/${film}/Tracks`, {});
  assert.ok(
    Number.isInteger(tracks.dual) && Number.isInteger(tracks.words),
    JSON.stringify(tracks),
  );
  const srt = await admin.ok("GET", `Videos/${film}/${film}/Subtitles/${tracks.dual}/0/Stream.srt`);
  assert.match(srt, /The dusty lantern\.\r?\nEl farol polvoriento\./);

  const word = { text: "lantern", meaning: "farol", sentence: "x", title: "t", timestampMs: 1 };
  await admin.ok("POST", "Lumiglot/Words", word);
  assert.equal((await admin.ok("POST", "Lumiglot/Words", word)).saved.length, 1);
  assert.equal((await guest.ok("GET", "Lumiglot/Words")).saved.length, 0);
  assert.deepEqual(await admin.ok("GET", "Lumiglot/Screens"), []);
}

await Promise.all(
  TAGS.map(async (tag) => {
    const id = startServer(tag);
    try {
      await check(`http://${docker("port", id, "8096").split("\n")[0]}`);
      console.log(`Jellyfin ${tag}: ok`);
    } catch (error) {
      console.error(`Jellyfin ${tag}: FAILED\n${docker("logs", "--tail", "40", id)}`);
      throw error;
    } finally {
      docker("rm", "-f", id);
    }
  }),
);
