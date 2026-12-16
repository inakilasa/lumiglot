// The learner's profile (one per device for now), stored in the study database.
import { type LumiglotDb, type Profile, profileSchema } from "@lumiglot/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { studyDb } from "./db";

const PROFILE_ID = "me";

export type ProfilePatch = Partial<Omit<Profile, "id">>;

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
  const parsed = profileSchema.safeParse(await db.profiles.get(PROFILE_ID));
  return parsed.success ? parsed.data : defaultProfile(nativeLang);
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

  useEffect(() => {
    let live = true;
    loadProfile(studyDb(), nativeLang)
      .then((loaded) => {
        if (!live || changed.current) return;
        latest.current = loaded;
        setProfile(loaded);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [nativeLang]);

  const update = useCallback((patch: ProfilePatch) => {
    const next = profileSchema.parse({ ...latest.current, ...patch, id: PROFILE_ID });
    changed.current = true;
    latest.current = next;
    setProfile(next);
    // Storage errors keep the change in memory for this session.
    saveProfile(studyDb(), next, {}).catch(() => undefined);
  }, []);

  return { profile, update };
}
