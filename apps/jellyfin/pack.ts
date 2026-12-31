// Makes the plugin's zips and the catalog file Jellyfin reads: node pack.ts <out dir> <public url>.
// Needs `node build.ts` first and the .NET SDK 10.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = import.meta.dirname;
const [out, url] = process.argv.slice(2);
if (!out || !url?.startsWith("https://")) throw new Error("Usage: pack.ts <out dir> <https url>");

/** Jellyfin offers the highest version whose targetAbi its server reaches, so 12 comes after 11. */
const BUILDS = [
  { framework: "net10.0", targetAbi: "12.0.0.0", suffix: 12 },
  { framework: "net9.0", targetAbi: "10.11.0.0", suffix: 11 },
];
const FILES = ["Lumiglot.Jellyfin.dll", "Jint.dll", "Acornima.dll"];
const NOTICES = ["NOTICE.txt", "PACKAGE-LICENSE.txt"];
const target = resolve(out);

const project = await readFile(`${root}/server/Lumiglot.Jellyfin.csproj`, "utf8");
const base = /<PluginBase>(\d+\.\d+\.\d+)<\/PluginBase>/.exec(project)?.[1];
if (!base) throw new Error("PluginBase not found in the project file");

async function pack({ framework, targetAbi, suffix }: (typeof BUILDS)[number]) {
  const version = `${base}.${suffix}`;
  const folder = `${root}/server/bin/Release/${framework}/publish`;
  const publish = [
    "publish",
    "-c",
    "Release",
    "-f",
    framework,
    "-o",
    folder,
    "--nologo",
    "-v",
    "q",
    "-p:RestoreLockedMode=true",
  ];
  execFileSync("dotnet", publish, { cwd: `${root}/server`, stdio: "inherit" });
  for (const file of NOTICES) await copyFile(`${root}/${file}`, `${folder}/${file}`);
  const name = `lumiglot-jellyfin_${version}.zip`;
  const zip = ["-m", "zipfile", "-c", `${target}/${name}`, ...FILES, ...NOTICES];
  execFileSync("python3", zip, { cwd: folder });
  const bytes = await readFile(`${target}/${name}`);
  return {
    version,
    changelog: "https://github.com/inakilasa/lumiglot/tree/main/apps/jellyfin",
    targetAbi,
    sourceUrl: `${url}/${name}`,
    // Jellyfin's catalog format asks for MD5.
    checksum: createHash("md5").update(bytes).digest("hex"),
    timestamp: new Date().toISOString(),
  };
}

await mkdir(target, { recursive: true });
const versions = [];
for (const build of BUILDS) versions.push(await pack(build));
const plugin = {
  guid: "6d1f0c3a-52f4-4d0e-9a43-0f7b8f2c61aa",
  name: "Lumiglot",
  overview: "Learn languages with your own films, with your phone as the remote",
  description:
    "Subtitles in two languages or with the hard words explained, on any TV, and a phone page that follows the film line by line and controls it.",
  owner: "inakilasa",
  category: "Subtitles",
  versions,
};
await writeFile(`${target}/manifest.json`, `${JSON.stringify([plugin], null, 2)}\n`);
