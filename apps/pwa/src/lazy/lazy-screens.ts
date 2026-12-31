import { lazy } from "react";

// Home is all a first visit needs. Every other screen is its own chunk (all of them precached).
const loadWatch = () => import("../watch/WatchScreen").then((m) => ({ default: m.WatchScreen }));
const loadPlayer = () =>
  import("../player/PlayerScreen").then((m) => ({ default: m.PlayerScreen }));

export const WatchScreen = lazy(loadWatch);
export const PlayerScreen = lazy(loadPlayer);
export const SavedScreen = lazy(() =>
  import("../saved/SavedScreen").then((m) => ({ default: m.SavedScreen })),
);
export const ReviewScreen = lazy(() =>
  import("../review/ReviewScreen").then((m) => ({ default: m.ReviewScreen })),
);
export const PlacementScreen = lazy(() =>
  import("../placement/PlacementScreen").then((m) => ({ default: m.PlacementScreen })),
);
export const SettingsScreen = lazy(() =>
  import("../settings/SettingsScreen").then((m) => ({ default: m.SettingsScreen })),
);

export const PrepareScreen = lazy(() =>
  import("../chapter/PrepareScreen").then((m) => ({ default: m.PrepareScreen })),
);
export const QuizScreen = lazy(() =>
  import("../chapter/QuizScreen").then((m) => ({ default: m.QuizScreen })),
);

/**
 * The watch flow ends in the player: fetch both while the person is still choosing subtitles.
 * A failed early fetch is silent; opening the screen for real reports it (see ScreenBoundary).
 */
export const preloadWatchFlow = () => {
  void loadWatch().catch(() => undefined);
  void loadPlayer().catch(() => undefined);
};
