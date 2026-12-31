// A made-up catalog (invented titles, drawn posters): no real film, no real request.
import type { Page, Route } from "@playwright/test";

const TITLES = [
  ["El faro del norte", "Northern Light"],
  ["Medianoche en Oporto", "Midnight in Porto"],
  ["La última estación", "The Last Station House"],
  ["Cartas a Vera", "Letters to Vera"],
  ["Marea alta", "High Tide"],
  ["El jardín de cristal", "The Glass Garden"],
  ["Ruta 9", "Route Nine"],
  ["Los inviernos", "The Winters"],
  ["Satélite", "Satellite"],
  ["Un verano prestado", "A Borrowed Summer"],
  ["La casa azul", "The Blue House"],
  ["Doce minutos", "Twelve Minutes Left"],
] as const;
const PAPER = ["#e4572e", "#17bebb", "#ffc914", "#2e282a", "#76b041", "#6a4c93"];
const PAGES = 3;
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };

const idOf = (page: number, i: number, tv: boolean) => (tv ? 5000 : 1000) + page * 100 + i;

function raw(id: number, es: boolean) {
  const tv = id >= 5000;
  const i = id % 100;
  const [spanish, english] = TITLES[i % TITLES.length] as (typeof TITLES)[number];
  const part = Math.floor((id % 1000) / 100);
  const title = `${es ? spanish : english}${part > 1 ? ` ${part}` : ""}`;
  const date = `${2024 - (i % 9)}-05-01`;
  const names = tv
    ? { name: title, original_name: english, first_air_date: date }
    : { title, original_title: english, release_date: date };
  return {
    id,
    ...names,
    media_type: tv ? "tv" : "movie",
    poster_path: i === 7 ? null : `/p${i}.jpg`,
    vote_average: 8.4 - i / 10,
    vote_count: 900,
  };
}

function details(id: number, es: boolean) {
  return {
    ...raw(id, es),
    backdrop_path: `/b${id % 100}.jpg`,
    runtime: 112,
    imdb_id: "tt0133093",
    genres: [{ name: es ? "Misterio" : "Mystery" }, { name: "Drama" }],
    overview: es
      ? "Una farera jubilada recibe cada noche la misma señal desde un barco que se hundió hace cuarenta años."
      : "A retired lighthouse keeper gets the same signal every night from a ship lost forty years ago.",
    seasons: [1, 2].map((season_number) => ({ season_number, episode_count: 3 })),
  };
}

const season = (number: number, es: boolean) => ({
  episodes: [1, 2, 3].map((n) => ({
    season_number: number,
    episode_number: n,
    name: es ? `La señal ${n}` : `The Signal ${n}`,
    runtime: 48,
    overview: es
      ? "Vera vuelve al faro y encuentra la puerta abierta."
      : "Vera finds the door open.",
    still_path: `/s${n}.jpg`,
  })),
});

function answer(url: URL): unknown {
  const es = url.searchParams.get("language") === "es-ES";
  const path = url.pathname.replace(/^(?:\/tmdb)?\/3\//, "");
  const one = /^(movie|tv)\/(\d+)$/.exec(path);
  if (one) return details(Number(one[2]), es);
  const episodes = /^tv\/\d+\/season\/(\d+)$/.exec(path);
  if (episodes) return season(Number(episodes[1]), es);
  const page = Number(url.searchParams.get("page") ?? 1);
  const query = url.searchParams.get("query")?.toLowerCase();
  const onlyTv = /\/tv/.test(path);
  const mixed = /multi|all/.test(path);
  const results = TITLES.map((_, i) => raw(idOf(page, i, onlyTv || (mixed && i % 3 === 1)), es));
  if (query === undefined) return { page, total_pages: PAGES, results };
  const found = results.filter((r) => JSON.stringify(r).toLowerCase().includes(query));
  return { page, total_pages: 1, results: found };
}

function drawn(url: URL): string {
  const [, letter = "p", digits = "0"] = /\/([pbs])(\d+)\.jpg$/.exec(url.pathname) ?? [];
  const n = Number(digits);
  const [w, h] = letter === "p" ? [342, 513] : [780, 440];
  const colour = (k: number) => PAPER[(n + k) % PAPER.length];
  const words = (TITLES[n % TITLES.length]?.[0] ?? "").toUpperCase().split(" ");
  const text = words
    .map((word, i) => `<text x="24" y="${64 + i * 46}" font-size="42">${word}</text>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <rect width="${w}" height="${h}" fill="${colour(0)}"/>
    <circle cx="${w * (0.3 + (n % 3) * 0.2)}" cy="${h * 0.66}" r="${h * 0.22}" fill="${colour(1)}"/>
    <path d="M0 ${h * 0.8}L${w * 0.45} ${h * 0.62}L${w} ${h * 0.86}V${h}H0z" fill="${colour(3)}"/>
    <g fill="#fff" font-family="sans-serif" font-weight="800">${letter === "p" ? text : ""}</g></svg>`;
}

export interface CatalogCalls {
  /** Who was asked, in order: "relay" or "tmdb", and the address below /3/. */
  asked: string[];
}

/** `relay`: the catalog works without a key; otherwise only with the learner's own. */
export async function mockCatalog(page: Page, { relay = true } = {}): Promise<CatalogCalls> {
  const calls: CatalogCalls = { asked: [] };
  const reply = (who: string) => (r: Route) => {
    const url = new URL(r.request().url());
    calls.asked.push(`${who} ${url.pathname.replace(/^(?:\/tmdb)?\/3\//, "")}${url.search}`);
    return r.fulfill({ status: 200, headers: cors, json: answer(url) });
  };
  if (relay)
    await page.route("https://lumiglot-relay.porton-7k2q.workers.dev/tmdb/3/**", reply("relay"));
  await page.route("https://api.themoviedb.org/3/**", reply("tmdb"));
  await page.route("https://image.tmdb.org/t/p/**", (r) =>
    r.fulfill({ contentType: "image/svg+xml", body: drawn(new URL(r.request().url())) }),
  );
  return calls;
}
