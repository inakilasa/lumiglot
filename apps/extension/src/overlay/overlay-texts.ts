// The words of the box, its notices and the word panel, in the browser's language (plain text only).
import type { MessageKey, translator } from "../shared/i18n";
import type { BoxLabels } from "./box";
import type { NoticeTexts } from "./content";
import type { PanelLabels } from "./word-panel";

const POS_KEYS: Record<string, MessageKey | undefined> = {
  n: "pos.n",
  nm: "pos.nm",
  nf: "pos.nf",
  v: "pos.v",
  adj: "pos.adj",
  adv: "pos.adv",
  prep: "pos.prep",
  conj: "pos.conj",
  pron: "pos.pron",
  det: "pos.det",
  intj: "pos.intj",
  phrase: "pos.phrase",
};

export function overlayTexts(t: ReturnType<typeof translator>): {
  notices: NoticeTexts;
  glossHint: string;
  panelLabels: PanelLabels;
  labels: BoxLabels;
} {
  return {
    notices: {
      noNativeTrack: t("notice.noNativeTrack"),
      noDictionary: t("notice.noDictionary"),
      dictionaryFailed: t("notice.dictionaryFailed"),
      dictionaryLoading: t("notice.dictionaryLoading"),
      glossLangDiffers: t("notice.glossLangDiffers"),
      captionsOff: t("notice.captionsOff"),
      noCaptions: t("notice.noCaptions"),
      live: t("notice.live"),
      inFrame: t("notice.inFrame"),
      unreadable: t("notice.unreadable"),
      noSubtitles: t("notice.noSubtitles"),
    },
    glossHint: t("notice.glossLangDiffers"),
    panelLabels: {
      region: t("panel.region"),
      loading: t("panel.loading"),
      notFound: t("panel.notFound"),
      unavailable: t("panel.unavailable"),
      failed: t("panel.failed"),
      expression: t("panel.expression"),
      save: t("panel.save"),
      savePhrase: (phrase) => t("panel.savePhrase").replace("{text}", () => phrase),
      saved: t("panel.saved"),
      saving: t("panel.saving"),
      saveFailed: t("panel.saveFailed"),
      close: t("panel.close"),
      attribution: t("panel.attribution"),
      pos: (pos) => {
        if (pos === "word") return ""; // the dictionary does not say what it is
        return POS_KEYS[pos] ? t(POS_KEYS[pos]) : pos;
      },
    },
    labels: {
      label: t("box.label"),
      sample: t("box.sample"),
      reset: t("box.reset"),
      resizeLeft: t("box.resizeLeft"),
      resizeRight: t("box.resizeRight"),
      stop: t("box.stopListening"),
    },
  };
}
