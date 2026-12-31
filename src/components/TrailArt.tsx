/** The drawings of the promise, in public/jardim/trilha. */
export type TrailPiece = "semente-compromisso";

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
