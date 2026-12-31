const petal = "M0 -150 C30 -110 30 -60 0 -30 C-30 -60 -30 -110 0 -150Z";

/** The flower of the app icon, without its square. */
export function AppFlower() {
  return (
    <svg viewBox="-156 -156 312 312" aria-hidden="true">
      {Array.from({ length: 8 }, (_, index) => (
        <path
          key={index}
          d={petal}
          fill="#fffaf2"
          transform={`rotate(${index * 45})`}
        />
      ))}
      <circle r="34" fill="#e9b949" />
    </svg>
  );
}
