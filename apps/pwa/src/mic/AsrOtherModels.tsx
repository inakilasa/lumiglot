import { asrModel } from "@lumiglot/sync";
import type { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";

interface Props {
  model: ReturnType<typeof useAsrModel>;
  busy: boolean;
  t: Translate;
}

/** Installed models this film does not use (e.g. Moonshine on a Spanish film): deletable here too. */
export function AsrOtherModels({ model, busy, t }: Props) {
  return (
    <>
      {model.others.map((id) => (
        <p className="hint" key={id}>
          {t("asr.other.title")} {t(`asr.name.${asrModel(id).family}`)} {t("asr.other.unused")}{" "}
          <button
            type="button"
            disabled={busy || model.transfer?.phase === "downloading"}
            onClick={() => void model.remove(id)}
          >
            {t("asr.other.delete")}
          </button>
        </p>
      ))}
    </>
  );
}
