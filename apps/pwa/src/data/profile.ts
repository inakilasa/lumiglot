// The learner's profile (one per device for now), stored in the study database.
import { type LumiglotDb, type Profile, profileSchema } from "@lumiglot/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { studyDb } from "./db";
import { withStudyLang } from "./level";
import type { ProfilePatch } from "./profile-patch";

const PROFILE_ID = "me";

export type { ProfilePatch };
/** A patch, or one worked out from the profile as it is right now (not as last rendered). */
export type ProfileChange = ProfilePatch | ((current: Profile) => ProfilePatch);

export function defaultProfile(nativeLang: string): Profile {
  return {
    id: PROFILE_ID,
    targetLang: "en",
    nativeLang,
    cefr: "B1",
    priorities: [],
    display: { bilingual: false, fontScale: 1 },
  };
}

/** Stored profile, or the defaults when none is stored or it fails validation. */
export async function loadProfile(db: LumiglotDb, nativeLang: string): Promise<Profile> {
  return (await loadStoredProfile(db, nativeLang)).profile;
}

/** Same, and whether a record was there at all (people with data start in advanced mode). */
export async function loadStoredProfile(db: LumiglotDb, nativeLang: string) {
  const row = await db.profiles.get(PROFILE_ID);
  const parsed = profileSchema.safeParse(row);
  return {
    profile: parsed.success ? withStudyLang(parsed.data) : defaultProfile(nativeLang),
    stored: row !== undefined,
  };
}

/** Validates and stores the patched profile; returns it. */
export async function saveProfile(
  db: LumiglotDb,
  current: Profile,
  patch: ProfilePatch,
): Promise<Profile> {
  const next = profileSchema.parse({ ...current, ...patch, id: PROFILE_ID });
  await db.profiles.put(next);
  return next;
}

/** Profile with defaults until loaded. A change made before loading finishes wins over the stored one. */
export function useProfile(nativeLang: string) {
  const [profile, setProfile] = useState<Profile>(() => defaultProfile(nativeLang));
  const latest = useRef(profile);
  const changed = useRef(false);
  // null until the stored profile was read: whether one was stored at all.
  const [stored, setStored] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    loadStoredProfile(studyDb(), nativeLang)
      .then((loaded) => {
        if (!live) return;
        setStored(loaded.stored);
        if (changed.current) return;
        latest.current = loaded.profile;
        setProfile(loaded.profile);
      })
      .catch(() => live && setStored(false));
    return () => {
      live = false;
    };
  }, [nativeLang]);

  const update = useCallback((change: ProfileChange) => {
    const patch = typeof change === "function" ? change(latest.current) : change;
    const next = profileSchema.parse({ ...latest.current, ...patch, id: PROFILE_ID });
    changed.current = true;
    latest.current = next;
    setProfile(next);
    // Storage errors keep the change in memory for this session.
    saveProfile(studyDb(), next, {}).catch(() => undefined);
  }, []);

  return { profile, update, stored };
}
