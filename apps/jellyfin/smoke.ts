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
const PLUGIN = "6d1f0c3a-52f4-4d0e-9a43-0f7b8f2c61aa";
const START_MS = 60_000;
const FILM = "Harbour Lights (2024)";
const SRT = {
  en: "1\n00:00:01,000 --> 00:00:03,000\nThe dusty lantern.\n",
  es: "1\n00:00:01,000 --> 00:00:03,000\nEl farol polvoriento.\n",
};

const SRT_LINE = "The dusty lantern.";
const ITALIAN_SRT = "1\n00:00:01,000 --> 00:00:03,000\nNon ce la faccio più con questa scimmia.\n";
const FRENCH_SRT = "1\n00:00:01,000 --> 00:00:03,000\nJ'en ai marre de cette lanterne.\n";

/** Written for a copy of the film with other times. */
const EARLY_SRT = [1, 4, 6]
  .map((second, i) => `${i + 1}\n00:00:0${second},000 --> 00:00:0${second + 1},000\nLine ${i}.\n`)
  .join("\n");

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
  // A track that does not say its language.
  subtitles.push(
    `printf '1\\n00:00:01,000 --> 00:00:03,000\\nAn unnamed track.\\n' > "${dir}/${FILM}.srt"`,
  );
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
    return /^[{[](?!Script Info)/.test(text) ? JSON.parse(text) : text;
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
    return list.Items[0]?.MediaStreams.length >= 4 ? list.Items[0].Id : undefined;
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

type Lab = Awaited<ReturnType<typeof setUp>>;

/** Choosing the film's subtitles: one of its tracks, a file, the time they are said. */
async function checkSubtitles({ admin, film, guest, viewer }: Lab): Promise<void> {
  const base = `Lumiglot/Films/${film}/Subtitles`;
  const before = await admin.ok("GET", base);
  assert.equal(before.study.automatic, true);
  assert.equal(before.tracks.length, 3, JSON.stringify(before.tracks));
  const unnamed = before.tracks.find((track: { language?: string }) => !track.language);
  assert.deepEqual(await admin.ok("GET", `${base}/${unnamed.key}/Sample`), ["An unnamed track."]);

  const choice = { role: "study", kind: "track", key: unnamed.key };
  assert.equal((await guest.call("GET", base)).status, 404);
  assert.equal((await guest.call("POST", `${base}/Choice`, choice)).status, 404);
  assert.equal((await viewer.call("POST", `${base}/Choice`, choice)).status, 403);
  assert.equal((await viewer.call("GET", `${base}/Search?role=study`)).status, 403);
  assert.equal((await viewer.ok("GET", base)).canManage, false);
  assert.equal((await admin.call("POST", `${base}/Choice`, { ...choice, key: "x" })).status, 400);
  await admin.ok("POST", `${base}/Choice`, choice);
  const firstLine = async () => (await admin.ok("GET", `Lumiglot/Films/${film}`)).lines[0].text;
  assert.equal(await firstLine(), "An unnamed track.");

  const file = { role: "study", name: "early.srt", text: EARLY_SRT };
  await admin.ok("POST", `${base}/File`, file);
  assert.equal(await firstLine(), "Line 0.");
  const bad = await admin.call("POST", `${base}/File`, { ...file, text: "<html>" });
  assert.deepEqual([bad.status, await bad.text()], [409, '"not-subtitles"']);
  await admin.ok("POST", `${base}/Offset`, { offsetMs: 1_500 });
  const tracks = await admin.ok("POST", `Lumiglot/Films/${film}/Tracks`, {});
  const srt = await admin.ok(
    "GET",
    `Videos/${film}/${film}/Subtitles/${tracks.original}/0/Stream.srt`,
  );
  assert.match(srt, /00:00:02,500 --> [^\n]*\n(<[^>]*>)?Line 0\./);

  const search = await admin.call("GET", `${base}/Search?role=study`);
  assert.deepEqual([search.status, await search.text()], [409, '"missing-key"']);
  await admin.ok("POST", `${base}/Choice`, { role: "study", kind: "auto" });
  assert.equal(await firstLine(), "The dusty lantern.");
}

/** Hard words: in capitals with the meaning below, or in colour when the owner asks for it. */
async function checkWords(admin: Client, film: string, index: number): Promise<void> {
  const read = (track: number, type: string) =>
    admin.ok("GET", `Videos/${film}/${film}/Subtitles/${track}/0/Stream.${type}`);
  // The meanings stay after the line, which ends at second 3.
  assert.match(
    await read(index, "srt"),
    /The DUSTY LANTERN\.\r?\nDUSTY = .*\r?\nLANTERN = .*[\s\S]*00:00:03,000 --> 00:00:11,000\r?\n(<[^>]*>)?DUSTY = /,
  );
  const plugin = `Plugins/${PLUGIN}/Configuration`;
  const settings = await admin.ok("GET", plugin);
  await admin.ok("POST", plugin, { ...settings, StyledTracks: true });
  const styled = await admin.ok("POST", `Lumiglot/Films/${film}/Tracks`, {});
  assert.match(await read(styled.words, "ass"), /Dialogue: 0,0:00:01\.00,.*\{\\c&H5CD3FF&\}dusty/);
  await admin.ok("POST", plugin, settings);
}

/** Learning another language: its own words, expressions and dictionary. */
async function checkLanguage(
  { admin, film }: Lab,
  lang: string,
  srt: string,
  keys: readonly string[],
): Promise<void> {
  const plugin = `Plugins/${PLUGIN}/Configuration`;
  const settings = await admin.ok("GET", plugin);
  await admin.ok("POST", plugin, { ...settings, StudyLanguage: lang });
  const base = `Lumiglot/Films/${film}/Subtitles`;
  await admin.ok("POST", `${base}/File`, { role: "study", name: `film.${lang}.srt`, text: srt });
  const [line] = (await admin.ok("GET", `Lumiglot/Films/${film}`)).lines;
  assert.equal(line.text, srt.trim().split("\n").at(-1));
  assert.deepEqual(
    line.words.map((word: { key: string }) => word.key),
    keys,
  );
  await admin.ok("POST", `${base}/Choice`, { role: "study", kind: "auto" });
  await admin.ok("POST", plugin, settings);
  assert.equal((await admin.ok("GET", `Lumiglot/Films/${film}`)).lines[0].text, SRT_LINE);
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
  assert.match(srt, /The DUSTY LANTERN\.\r?\nEl farol polvoriento\./);
  await checkWords(admin, film, tracks.words);

  await checkSubtitles({ admin, film, guest, viewer });
  const lab = { admin, film, guest, viewer };
  await checkLanguage(lab, "fr", FRENCH_SRT, ["en avoir marre", "lanterne"]);
  await checkLanguage(lab, "it", ITALIAN_SRT, ["farcela", "scimmia"]);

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
