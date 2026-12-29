export function Avatar({ name }: { name: string }) {
  let h = 0;
  for (const ch of name) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return (
    <svg className="avatar" aria-hidden="true" viewBox="0 0 48 48">
      <rect width="48" height="48" fill="#292332" />
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          transform={
            "translate(" +
            (i % 3) * 16 +
            " " +
            Math.floor(i / 3) * 16 +
            ") rotate(" +
            ((h >>> (i * 2)) % 4) * 90 +
            " 8 8)"
          }
          d="M1 1H15L1 15Z"
          fill={["#a78bfa", "#ff9671", "#7dd3fc"][(h + i) % 3]}
        />
      ))}
    </svg>
  );
}
