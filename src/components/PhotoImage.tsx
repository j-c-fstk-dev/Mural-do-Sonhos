import type { CSSProperties, PointerEventHandler } from "react";
import { usePhotoUrl, type Crop, type CropShape } from "../data/crop";
import type { Repository } from "../data/repository";

/** A photo of the mural, whole or only its cut part. */
export function PhotoImage({
  assetId,
  repository,
  alt,
  className = "",
  crop,
  shape,
  style,
  onPointerDown,
}: {
  style?: CSSProperties;
  onPointerDown?: PointerEventHandler<HTMLImageElement>;
  assetId: string;
  repository: Repository;
  alt: string;
  className?: string;
  crop?: Crop;
  shape?: CropShape;
}) {
  const { url, missing } = usePhotoUrl(assetId, repository, crop, shape);
  return url ? (
    <img
      src={url}
      alt={alt}
      className={className}
      style={style}
      draggable={false}
      onPointerDown={onPointerDown}
    />
  ) : (
    <div
      className="image-placeholder"
      role="img"
      aria-label={missing ? "Imagem não encontrada" : "Carregando imagem"}
    >
      {missing ? "Imagem não encontrada" : "Carregando…"}
    </div>
  );
}
