// One running copy of the page script holds the box only while the background says it is its own
// (docs/adr/0014): it builds the box then, and takes it down when the box moves to another frame.
import { readSettings } from "../shared/settings";
import type { Controller } from "./controller";
import type { LinkFeed } from "./link-feed";
import type { OwnWiring } from "./own-wiring";
import type { PageScope } from "./page-scope";

export interface Built {
  controller: Controller;
  wiring: OwnWiring;
  feed: LinkFeed;
}

export class BoxHolder {
  private scope: PageScope | null = null;
  built: Built | null = null;

  constructor(
    private readonly build: (scope: PageScope) => Built | null,
    /** Turned off (site, or frame inside the page): stop everything. */
    private readonly turnedOff: () => void,
  ) {}

  /** The storage key whose changes matter, once known. */
  get key(): string | null {
    return this.scope?.key ?? null;
  }

  setScope(scope: PageScope): void {
    this.scope = scope;
    void this.refresh();
  }

  async refresh(): Promise<void> {
    if (!this.scope) return;
    const [settings, site] = await Promise.all([readSettings(), this.scope.read()]);
    if (!site) return this.turnedOff();
    this.built?.controller.update(settings, site);
  }

  setOwner(yours: boolean): void {
    if (yours && !this.built && this.scope) {
      this.built = this.build(this.scope);
      void this.refresh();
    } else if (!yours && this.built) {
      this.built.feed.dispose();
      this.built.wiring.dispose();
      this.built.controller.dispose();
      this.built = null;
    }
  }

  dispose(): void {
    this.built?.feed.dispose();
    this.built?.wiring.dispose();
    this.built?.controller.dispose({ discardPendingPlacement: true });
    this.built = null;
  }
}
