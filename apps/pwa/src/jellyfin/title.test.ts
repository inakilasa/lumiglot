import { beforeEach, describe, expect, it, vi } from "vitest";

const flow = vi.hoisted(() => ({
  searchTitles: vi.fn(),
  loadDetails: vi.fn(),
  loadEpisodes: vi.fn(),
}));
vi.mock("../watch/flow", () => flow);

const { searchTextFor, selectionForItem } = await import("./title");

const series = { providerId: "tmdb", id: "1396", kind: "series", title: "Breaking Bad" };
beforeEach(() => {
  vi.clearAllMocks();
  flow.loadDetails.mockImplementation(
    async (item: { id: string; kind: string; title: string }) => ({ ...item }),
  );
  flow.loadEpisodes.mockResolvedValue([{ season: 1, number: 2, title: "Cat's in the Bag" }]);
});

describe("selectionForItem", () => {
  it("uses the server's TMDB id for a film without searching", async () => {
    const selection = await selectionForItem({
      id: "a",
      kind: "movie",
      name: "The Matrix",
      tmdbId: "603",
    });
    expect(selection?.details).toMatchObject({ id: "603", kind: "movie" });
    expect(flow.searchTitles).not.toHaveBeenCalled();
  });

  it("finds an episode by the one series with that exact name", async () => {
    flow.searchTitles.mockResolvedValue([series, { ...series, id: "2", kind: "movie" }]);
    const item = {
      id: "e",
      kind: "episode" as const,
      name: "x",
      seriesName: "breaking bad",
      season: 1,
      episode: 2,
    };
    const selection = await selectionForItem(item);
    expect(selection?.episode?.number).toBe(2);
    expect(flow.loadEpisodes).toHaveBeenCalledWith("1396", 1);
  });

  it("gives up (search box filled instead) on several matches, no match or no catalog key", async () => {
    flow.searchTitles.mockResolvedValue([series, { ...series, id: "9" }]);
    const item = {
      id: "e",
      kind: "episode" as const,
      name: "x",
      seriesName: "Breaking Bad",
      season: 1,
      episode: 2,
    };
    expect(await selectionForItem(item)).toBeNull();
    flow.searchTitles.mockRejectedValue(new Error("missing key"));
    expect(
      await selectionForItem({ id: "m", kind: "movie", name: "Alien", year: 1979 }),
    ).toBeNull();
    expect(searchTextFor(item)).toBe("Breaking Bad");
  });
});
