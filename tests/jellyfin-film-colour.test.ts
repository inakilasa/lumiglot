import { expect, it } from "vitest";
import { filmColour as remote } from "../apps/jellyfin/src/shared/film-colour";
import { filmColour as app } from "../apps/pwa/src/app/film-colour";

it("a film has the same colour in the app and in the Jellyfin plugin", () => {
  for (const title of ["Harbour Lights (2024)", "The Lodge · 1x02 · Fog", "Amélie", "", "用心棒"]) {
    expect(remote(title)).toBe(app(title));
  }
});
