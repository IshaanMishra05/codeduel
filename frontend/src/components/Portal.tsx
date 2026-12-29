import { useRef, type PointerEvent } from "react";
import { Check, MousePointer2 } from "lucide-react";

// The two four-letter SVGs share a cap height and stack without scaling down the O.
const d =
  "M0 0H61C110 0 139 28 139 72S110 144 61 144H0ZM40 36V108H60C85 108 98 96 98 72S85 36 60 36Z";
const e = "M0 0H111V34H39V55H103V87H39V110H111V144H0Z";

export function Portal() {
  const ring = useRef<HTMLImageElement>(null);
  function move(ev: PointerEvent<HTMLDivElement>) {
    if (
      ev.pointerType !== "mouse" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const area = ev.currentTarget.getBoundingClientRect();
    const x = (2 * (ev.clientX - area.left)) / area.width - 1;
    const y = (2 * (ev.clientY - area.top)) / area.height - 1;
    ev.currentTarget.style.setProperty("--x", x.toFixed(3));
    ev.currentTarget.style.setProperty("--y", y.toFixed(3));
  }
  function spin() {
    const img = ring.current;
    if (
      !img ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !img.animate
    )
      return;
    img.getAnimations().forEach((animation) => animation.cancel());
    img.animate(
      [
        { transform: "rotate(0) scale(1)" },
        { transform: "rotate(150deg) scale(1.19)", offset: 0.36 },
        { transform: "rotate(360deg) scale(1)" },
      ],
      { duration: 950, easing: "cubic-bezier(.2,.68,.31,1)" },
    );
  }
  return (
    <div
      className="portal-art"
      onPointerMove={move}
      onPointerLeave={(ev) => {
        ev.currentTarget.style.removeProperty("--x");
        ev.currentTarget.style.removeProperty("--y");
      }}
    >
      <div className="wordmark" role="group" aria-label="CodeDuel">
        <div className="half">
          <svg
            viewBox="0 0 562 146"
            fill="currentColor"
            fillRule="evenodd"
            aria-hidden="true"
          >
            <path d="M147 58H105C101 44 91 36 75 36C54 36 41 51 41 73S54 110 75 110C91 110 102 101 105 88H147C142 123 116 146 75 146C31 146 0 116 0 73S31 0 75 0C115 0 142 23 147 58Z" />
            <path d={d} transform="translate(300 1)" />
            <path d={e} transform="translate(451 1)" />
          </svg>
          <svg
            className="orbit far"
            viewBox="0 0 562 146"
            fill="none"
            aria-hidden="true"
          >
            <path
              transform="rotate(-28 221 73)"
              stroke="#947dc8"
              strokeWidth=".8"
              d="M45 73A176 35 0 0 1 397 73"
            />
          </svg>
          <button
            className="torus"
            type="button"
            aria-label="Spin the CodeDuel portal"
            onClick={spin}
          >
            <img
              src="/portal.webp"
              width="768"
              height="768"
              fetchPriority="high"
              ref={ring}
              alt=""
              draggable="false"
            />
          </button>
          <svg
            className="orbit"
            viewBox="0 0 562 146"
            fill="none"
            aria-hidden="true"
          >
            <g transform="rotate(-28 221 73)">
              <path
                stroke="url(#arc)"
                strokeWidth=".85"
                d="M45 73A176 35 0 0 0 397 73"
              />
              <path
                className="streak"
                d="M45 73A176 35 0 0 0 397 73"
                stroke="#fff"
                pathLength="342"
                strokeDasharray="12 330"
                strokeLinecap="round"
              />
              <circle cx="389" cy="62.6" r="5.7" fill="url(#ember)" />
              <circle cx="101" cy="98.6" r="2.8" fill="#d4c5fc" />
            </g>
            <defs>
              <linearGradient id="arc">
                <stop stopColor="#9671e3" />
                <stop offset=".42" stopColor="#eee7ff" />
                <stop offset="1" stopColor="#af94ed" />
              </linearGradient>
              <radialGradient id="ember" cx=".34" cy=".25" r=".8">
                <stop stopColor="#ffdac1" />
                <stop offset=".48" stopColor="#ff9671" />
                <stop offset="1" stopColor="#a94025" />
              </radialGradient>
            </defs>
          </svg>
        </div>
        <svg
          className="half"
          viewBox="0 0 529 146"
          fill="currentColor"
          fillRule="evenodd"
          aria-hidden="true"
        >
          <path d={d} transform="translate(0 1)" />
          <path d="M150 1H191V83Q191 110 217 110T243 83V1H284V84Q284 146 217 146T150 84Z" />
          <path d={e} transform="translate(298 1)" />
          <path d="M422 1H463V109H529V145H422Z" />
        </svg>
      </div>
      <div className="cursor-note code-note" aria-hidden="true">
        <MousePointer2 />
        <code>
          <b>return</b> true;
        </code>
      </div>
      <div className="cursor-note pass-note" aria-hidden="true">
        <MousePointer2 />
        <code>
          <Check size={15} strokeWidth={3} /> Accepted
        </code>
      </div>
      <i className="glint glint-a" aria-hidden="true" />
      <i className="glint glint-b" aria-hidden="true" />
    </div>
  );
}
