import { CEFR_LEVELS, type Profile } from "@lumiglot/core";
import { switchTarget } from "../data/level";
import type { ProfilePatch } from "../data/profile";
import { hasLevelTest, nativeOffersFor, TARGET_OFFERS } from "../first-use/languages";
import type { Translate } from "../i18n/i18n";
import { languageLabel } from "../watch/language-name";
import { rememberLang } from "../watch/study-lang";

/** Settings → Languages and level: what I learn, my language, my level, the level test. */
export function StudySection({
  profile,
  onProfile,
  locale,
  onTest,
  t,
}: {
  profile: Profile;
  onProfile: (patch: ProfilePatch) => void;
  locale: string;
  onTest: () => void;
  t: Translate;
}) {
  const target = TARGET_OFFERS.find((offer) => offer.code === profile.targetLang);
  const natives = nativeOffersFor(profile.targetLang);
  const native = natives.find((offer) => offer.code === profile.nativeLang);
  return (
    <section className="section" aria-labelledby="settings-study">
      <h3 id="settings-study">{t("settings.study")}</h3>
      <label htmlFor="settings-target">{t("settings.target")}</label>
      <select
        id="settings-target"
        value={profile.targetLang}
        onChange={(event) => {
          rememberLang(event.target.value); // the next search starts in it
          onProfile(switchTarget(profile, event.target.value));
        }}
      >
        {TARGET_OFFERS.map(({ code }) => (
          <option key={code} value={code}>
            {languageLabel(locale, code)}
          </option>
        ))}
      </select>
      {target?.limit && <p className="hint">{t(target.limit)}</p>}
      <label htmlFor="settings-native">{t("settings.native")}</label>
      <select
        id="settings-native"
        value={native ? profile.nativeLang : ""}
        onChange={(event) => onProfile({ nativeLang: event.target.value })}
      >
        {!native && <option value="">{languageLabel(locale, profile.nativeLang)}</option>}
        {natives.map(({ code }) => (
          <option key={code} value={code}>
            {languageLabel(locale, code)}
          </option>
        ))}
      </select>
      {native?.limit && <p className="hint">{t(native.limit)}</p>}
      <label htmlFor="settings-level">{t("player.level")}</label>
      <select
        id="settings-level"
        value={profile.cefr}
        onChange={(event) => onProfile({ cefr: event.target.value as Profile["cefr"] })}
      >
        {CEFR_LEVELS.map((level) => (
          <option key={level} value={level}>
            {level} · {t(`firstUse.level.${level}`)}
          </option>
        ))}
      </select>
      {hasLevelTest(profile.targetLang) && (
        <button type="button" onClick={onTest}>
          {t("settings.levelTest")}
        </button>
      )}
    </section>
  );
}
