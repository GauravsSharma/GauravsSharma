import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const FONT_DIR = path.join(ROOT, 'node_modules', '@fontsource', 'jetbrains-mono', 'files');

let font400Promise = null;
let font700Promise = null;

function loadFont400() {
  if (!font400Promise) {
    font400Promise = fs.readFile(path.join(FONT_DIR, 'jetbrains-mono-latin-400-normal.woff2'));
  }
  return font400Promise;
}

function loadFont700() {
  if (!font700Promise) {
    font700Promise = fs.readFile(path.join(FONT_DIR, 'jetbrains-mono-latin-700-normal.woff2'));
  }
  return font700Promise;
}

/**
 * Subsets JetBrains Mono (400 and 700) to only the characters used in a card
 * and returns CSS @font-face rules with base64 woff2 data URIs.
 */
export async function buildSubsetFontCss(usedText) {
  const uniqueChars = Array.from(new Set(` ${usedText}`)).sort().join('');
  const [buf400, buf700] = await Promise.all([loadFont400(), loadFont700()]);
  const [sub400, sub700] = await Promise.all([
    subsetFont(buf400, uniqueChars, { targetFormat: 'woff2' }),
    subsetFont(buf700, uniqueChars, { targetFormat: 'woff2' }),
  ]);

  return `@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("data:font/woff2;base64,${sub400.toString('base64')}") format('woff2');
}
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 700;
  font-display: swap;
  src: url("data:font/woff2;base64,${sub700.toString('base64')}") format('woff2');
}`;
}
