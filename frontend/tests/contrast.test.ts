// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
const css = readFileSync(
  new URL("../src/app/globals.css", import.meta.url),
  "utf8",
);
function luminance(hex: string) {
  const full =
    hex.length === 4 ? "#" + [...hex.slice(1)].map((x) => x + x).join("") : hex;
  const rgb = [1, 3, 5]
    .map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
it.each([":root", ":root.light"])(
  "checks text, focus and form boundary tokens in %s",
  (selector) => {
    const body = css.slice(css.indexOf(selector + " {")).split("}")[0];
    const tokens = Object.fromEntries(
      [...body.matchAll(/--([\w-]+):\s*(#[a-f\d]+);/gi)].map((m) => [
        m[1],
        m[2],
      ]),
    );
    for (const background of ["background", "surface", "card", "soft"]) {
      for (const text of ["foreground", "muted", "error"])
        expect(
          contrast(tokens[text], tokens[background]),
          `${text}/${background}`,
        ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.cyan, tokens[background]),
        "focus",
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrast(tokens["control-border"] ?? tokens.line, tokens[background]),
        "input boundary",
      ).toBeGreaterThanOrEqual(3);
    }
  },
);
