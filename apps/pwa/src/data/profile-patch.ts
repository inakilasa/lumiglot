import type { Profile } from "@lumiglot/core";

export type ProfilePatch = Partial<Omit<Profile, "id">>;
