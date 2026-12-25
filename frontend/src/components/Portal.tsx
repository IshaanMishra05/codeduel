import { useRef } from "react";

const glyphs: Record<string, string> = {
  C: "M87 0H24L0 25V115L24 140H87V110H37L31 103V37L38 30H87Z",
  O: "M23 0H70L94 24V116L70 140H23L0 116V24ZM31 36V104L37 110H58L63 104V36L57 30H37Z",
  D: "M0 0H57Q99 0 99 45V95Q99 140 57 140H0ZM32 30V110H52Q67 110 67 92V48Q67 30 52 30Z",
  E: "M0 0H84V30H32V54H74V82H32V110H84V140H0Z",
  U: "M0 0H32V103L39 110H55L62 103V0H94V116L70 140H24L0 116Z",
  L: "M0 0H32V110H82V140H0Z",
};
const letters = [..."CODEDUEL"];
const offsets = [0, 97, 201, 310, 404, 513, 617, 711];
export function Portal() {
  const scene = useRef<SVGSVGElement>(null);
  function reset() {
    scene.current?.style.setProperty("--shift", "0px");
  }
  return (
    <svg
      ref={scene}
      className="portal"
      viewBox="-35 -42 865 238"
      role="img"
      aria-label="CodeDuel wordmark with a lavender letter portal"
      onPointerMove={(e) => {
        if (
          e.pointerType === "mouse" &&
          !matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          const r = e.currentTarget.getBoundingClientRect();
          scene.current?.style.setProperty(
            "--shift",
            ((e.clientX - r.left) / r.width) * 8 - 4 + "px",
          );
        }
      }}
      onPointerLeave={reset}
    >
      <defs>
        <linearGradient id="shell" x2="0.8" y2="1">
          <stop stopColor="#eadfff" />
          <stop offset=".38" stopColor="#d2b6ff" />
          <stop offset=".7" stopColor="#8b6bc2" />
          <stop offset="1" stopColor="#b193e7" />
        </linearGradient>
      </defs>
      <g className="portal-contours" aria-hidden="true" fill="none">
        {Array.from({length: 13}, (_, i) => <ellipse key={i}
          cx={458 + i * 4} cy={66 - i * 1.5} rx={40 + i * 12} ry={21 + i * 6}
          transform="rotate(-22 458 66)" stroke={i % 4 === 0 ? "#a78bfa" : "#65557e"} opacity={0.65 - i * 0.03} />)}
      </g>
      <g fill="#e8e6e4">
        {letters.map(
          (c, i) =>
            i !== 4 && (
              <path
                key={i}
                d={glyphs[c]}
                transform={"translate(" + offsets[i] + " 0)"}
                fillRule="evenodd"
              />
            ),
        )}
      </g>
      <g transform="translate(404 0)">
        <g className="portal-depth">
          {Array.from({ length: 23 }, (_, i) => (
            <path
              key={i}
              transform={
                "translate(" + (22 - i) * 0.92 + " " + (22 - i) * -0.74 + ")"
              }
              d={glyphs.D}
              fillRule="evenodd"
              fill={i === 22 ? "url(#shell)" : i % 2 ? "#4a3464" : "#a282ca"}
              stroke="#21162d"
              strokeWidth=".65"
            />
          ))}
        </g>
      </g>
      <g fill="none" stroke="#ff9671" strokeWidth=".9">
        <path className="orbit-signal" d="M428 91Q488 124 534 79T496 28" strokeDasharray="2 3" />
        <path d="m493 31 3-4 5 2" />
      </g>
      <g fill="#a78bfa">
        <circle cx="538" cy="69" r="2.3" />
        <path d="m424 -28 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
      </g>
    </svg>
  );
}
