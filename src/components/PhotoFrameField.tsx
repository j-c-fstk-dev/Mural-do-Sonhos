import type { PhotoFrame } from "../data/model";
import { photoFrameLabels } from "../data/photoFrames";

export function PhotoFrameField({
  value,
  onChange,
  fromLayout = false,
}: {
  value?: PhotoFrame;
  onChange: (value?: PhotoFrame) => void;
  fromLayout?: boolean;
}) {
  return (
    <label>
      Moldura da foto
      <select
        value={value ?? (fromLayout ? "" : "plain")}
        onChange={(event) =>
          onChange((event.target.value || undefined) as PhotoFrame | undefined)
        }
      >
        {fromLayout && <option value="">Cartão do modelo</option>}
        {Object.entries(photoFrameLabels).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
