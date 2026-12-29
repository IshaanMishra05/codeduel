// Regenerate with "node art/portal.mjs" in frontend (requires ImageMagick).
// Bake the lit, fluted torus once. In the browser only its flat layers need to move.
import { execFileSync } from "node:child_process";

const size = 768,
  samples = 2;
const pixels = Buffer.alloc(size * size * 4);
const { sin, cos, hypot, max, min, pow } = Math;
const band = (x, width) => Math.exp(-((x / width) ** 2));
const tilt = 0.59;
const angle = 0.55;
function shade(u, v) {
  const x = cos(angle) * u + sin(angle) * v;
  const y = -sin(angle) * u + cos(angle) * v;
  const X = x * cos(tilt);
  const Z = x * sin(tilt);
  let z = 1.1,
    a,
    b,
    len;
  // Sphere trace along an orthographic camera ray into the torus.
  for (let i = 0; i < 80; i++) {
    a = X - z * sin(tilt);
    b = Z + z * cos(tilt);
    len = hypot(a, y);
    const d = hypot(len - 0.725, b) - 0.269;
    if (d < 0.00015) break;
    z -= d;
    if (z < -1 || i === 79) return null;
  }
  const t = Math.atan2(y, a),
    phi = Math.atan2(b, len - 0.725);
  const rib = t * 116 + phi * 2;
  const groove = pow(0.5 + 0.5 * cos(rib), 8);
  const face = phi + 0.23 * sin(rib) * (0.6 + 0.4 * cos(rib));
  const nx = cos(t) * cos(face) * cos(tilt) + sin(face) * sin(tilt),
    ny = sin(t) * cos(face);
  const nz = max(0, -cos(t) * cos(face) * sin(tilt) + sin(face) * cos(tilt));
  const sky = -nx * 0.24 - ny * 0.97;
  const rim = pow(1 - nz, 3);
  const key = max(0, sky * 0.8 + nz * 0.56 + nx * 0.22);
  const edge = band(sky + 0.7, 0.13);
  const soft = band(sky - 0.7, 0.19);
  const glint =
    band(sky - 0.64, 0.04) +
    band(sky + 0.73, 0.025) * 0.8 +
    band(nz - 0.09, 0.035);
  const light =
    0.09 +
    0.13 * cos(t * 3 + 0.6) +
    0.55 * key +
    0.27 * nz +
    0.26 * edge +
    0.24 * soft;
  const shine = 0.51 * pow(key, 13) + 0.63 * glint + 0.46 * rim + 0.2 * edge;
  const d = (1 - 0.72 * groove) * (0.89 + 0.11 * cos(rib + 1.6));
  const color = [
    0.76 * light + 0.08 * edge + shine,
    0.59 * light + 0.11 * soft + shine,
    1.07 * light + 0.13 + 0.1 * soft + shine,
  ];
  return color.map((c) => 255 * min(1, max(0.04, c * d)));
}
for (let i = 0; i < size * size; i++) {
  const rgb = [0, 0, 0];
  let n = 0;
  for (let j = 0; j < samples * samples; j++) {
    const u = (((i % size) + ((j % samples) + 0.5) / samples) / size) * 2 - 1;
    const v =
      ((Math.floor(i / size) + (Math.floor(j / samples) + 0.5) / samples) /
        size) *
        2 -
      1;
    const result = shade(u, v);
    if (!result) continue;
    for (let k = 0; k < 3; k++) rgb[k] += result[k];
    n++;
  }
  if (n) {
    for (let k = 0; k < 3; k++) pixels[4 * i + k] = Math.round(rgb[k] / n);
    pixels[4 * i + 3] = Math.round((255 * n) / (samples * samples));
  }
}
execFileSync(
  "convert",
  [
    "-size",
    size + "x" + size,
    "-depth",
    "8",
    "rgba:-",
    "-quality",
    "94",
    "public/portal.webp",
  ],
  { input: pixels },
);
