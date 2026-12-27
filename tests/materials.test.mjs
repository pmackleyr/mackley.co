import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const theme = read("theme.css");
const css = theme + read("styles.css");

test("film and poster share grayscale without desaturating the product", () => {
  assert.match(css, /\.film\s*\{[^}]*filter:\s*grayscale\(1\)/);
  assert.doesNotMatch(css, /\.mk-gallery[^{}]*\{[^}]*grayscale/);
});

test("shared storefront sizes and responsive quotation typography", () => {
  const sizes = [...css.matchAll(/--type-([a-z]+): clamp\(/g)].map(match => match[1]);
  assert.deepEqual(sizes, ["text", "lead", "display"]);
  assert.match(css, /h1 \{ font-size: var\(--type-display\)/);
  assert.match(css, /\.voice blockquote \{[^}]*clamp\([^}]*var\(--serif\)/);
  assert.match(css, /\.opening blockquote, \.sutra blockquote \{[^}]*clamp\(/);
});

test("navigation has an opaque high-contrast fallback and motion can be reduced", () => {
  assert.match(css, /prefers-reduced-transparency: reduce[^{}]+prefers-contrast: more[^}]+\.masthead[^}]+background: var\(--silver\)[^}]+backdrop-filter: none/);
  assert.match(css, /prefers-reduced-motion: reduce[^}]+scroll-behavior: auto/);
});

test("ink pink stays legible against the white background", () => {
  const luminance = (name) => {
    const hex = css.match(new RegExp("--" + name + ": #([a-f0-9]{6});"))[1];
    return hex.match(/../g).map(v => parseInt(v, 16) / 255)
      .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  };
  assert.ok((luminance("silver") + 0.05) / (luminance("berry") + 0.05) >= 4.5);
});
