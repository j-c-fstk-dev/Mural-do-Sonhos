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
}: {
  assetId: string;
  repository: Repository;
  alt: string;
  className?: string;
  crop?: Crop;
  shape?: CropShape;
}) {
  const { url, missing } = usePhotoUrl(assetId, repository, crop, shape);
  return url ? (
    <img src={url} alt={alt} className={className} draggable={false} />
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
