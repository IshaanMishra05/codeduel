// Offset ellipses describe a continuous helix without a canvas or a render loop.
export function Coil({
  color = "lavender",
}: {
  color?: "ice" | "lavender" | "coral";
}) {
  return (
    <svg
      viewBox="0 0 420 240"
      className={"coil " + color}
      aria-hidden="true"
      fill="none"
    >
      <g stroke="currentColor" strokeWidth="1.35">
        {Array.from({ length: 54 }, (_, i) => {
          const t = i / 53;
          const y = 120 + 32 * Math.sin(2 * Math.PI * t);
          return (
            <ellipse
              key={i}
              cx={90 + 240 * t}
              cy={y}
              rx={52}
              ry={85}
              opacity={0.45 + 0.5 * Math.sin(t * 3.14)}
              transform={`rotate(${-55 + t * 230} ${90 + 240 * t} ${y})`}
            />
          );
        })}
      </g>
      <circle cx="358" cy="37" r="6" fill="var(--coral)" />
      <path d="M34 66l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="var(--ice)" />
    </svg>
  );
}
