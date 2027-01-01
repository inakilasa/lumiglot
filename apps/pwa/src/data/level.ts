// The learner's level in each language: `cefr` is the one of the language being learnt.
import type { Profile } from "@lumiglot/core";
import { type CefrLevel, STUDY_LANGS, studyLangOf } from "@lumiglot/nlp";
import { nativeAfterTarget } from "../first-use/languages";
import type { ProfilePatch } from "./profile-patch";

const base = (lang: string) => lang.split("-")[0] ?? lang;
/** A language never studied here starts from the bottom; the level and its test are right below. */
const FIRST_LEVEL: CefrLevel = "A1";

/** Level for the words of a film in `lang`, which may not be the language being learnt now. */
export function levelFor(profile: Profile, lang: string): CefrLevel {
  if (base(lang) === base(profile.targetLang)) return profile.cefr;
  const own = profile.levels?.[base(lang)];
  const isNew = studyLangOf(lang) !== undefined && studyLangOf(profile.targetLang) !== undefined;
  return own ?? (isNew ? FIRST_LEVEL : profile.cefr);
}

/** Changing the language being learnt: each one keeps its own level. */
export function switchTarget(profile: Profile, code: string): ProfilePatch {
  const levels = { ...profile.levels, [base(profile.targetLang)]: profile.cefr };
  return {
    targetLang: code,
    nativeLang: nativeAfterTarget(profile.nativeLang, code, profile.targetLang),
    cefr: levels[base(code)] ?? FIRST_LEVEL,
    levels,
  };
}

/**
 * A profile from when languages without words could be learnt: it goes on with the first one that
 * can and is not the person's own, at the level they already saw in its films. Nothing is lost:
 * the level of the old language stays in `levels`.
 */
export function withStudyLang(profile: Profile): Profile {
  if (studyLangOf(profile.targetLang)) return profile;
  const next = STUDY_LANGS.find((lang) => lang !== base(profile.nativeLang)) ?? STUDY_LANGS[0];
  return {
    ...profile,
    targetLang: next,
    cefr: levelFor(profile, next),
    levels: { ...profile.levels, [base(profile.targetLang)]: profile.cefr },
  };
}

/** A level picked while watching a film in `lang`. */
export function changeLevel(profile: Profile, lang: string, level: CefrLevel): ProfilePatch {
  if (base(lang) === base(profile.targetLang)) return { cefr: level };
  return { levels: { ...profile.levels, [base(lang)]: level } };
}
