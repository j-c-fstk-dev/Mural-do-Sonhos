/** The drawings of the path to the dream, in public/jardim/trilha. */
export type TrailPiece =
  | "pedra-feita"
  | "pedra-agora"
  | "pedra-depois"
  | "portal-sonho"
  | "placa-etapa"
  | "arbusto"
  | "arvore"
  | "flores-chao"
  | "nuvem-1"
  | "nuvem-2"
  | "semente-compromisso"
  | "presente"
  | "presente-aberto";

export function TrailArt({
  piece,
  className,
  style,
}: {
  piece: TrailPiece;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}jardim/trilha/${piece}.webp`}
      alt=""
      draggable={false}
      className={className}
      style={style}
    />
  );
}
