import { buildSubsetFontCss } from './fonts.mjs';

export function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function wrapLines(text, maxChars) {
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function renderCardFrame(width, height, theme, rx = 14) {
  return `<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="${rx}" fill="${theme.card}" stroke="${theme.border}" stroke-width="2"/>`;
}

export function renderSampleBadge(x, y, theme) {
  return `<g transform="translate(${x}, ${y})">
    <rect x="0" y="0" width="96" height="22" rx="4" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <rect x="7" y="7" width="8" height="8" rx="1.5" fill="${theme.squares[3]}"/>
    <text x="20" y="15" font-size="11" font-weight="700" fill="${theme.secondaryText}">Sample data</text>
  </g>`;
}

/**
 * Wraps card content with subsetted JetBrains Mono @font-face, shared reduced-motion rule, and valid SVG root.
 */
export async function buildSvgDocument({ width, height, label, usedText, css, body }) {
  const fontCss = await buildSubsetFontCss(usedText);
  const baseCss = `
${fontCss}
* {
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
text {
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
  }
}
${css}
`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(label)}">
  <style><![CDATA[${baseCss}]]></style>
  ${body}
</svg>
`;
}

/**
 * Basic structural SVG sanity check: balanced tags, no scripts, no external URLs, valid root.
 */
export function assertValidSvg(svg, name) {
  if (!svg.startsWith('<svg ') || !svg.trimEnd().endsWith('</svg>')) {
    throw new Error(`${name}: missing <svg> root wrapper`);
  }
  if (/<script\b/i.test(svg) || /\bon\w+\s*=/i.test(svg) || /:hover\b/i.test(svg)) {
    throw new Error(`${name}: contains disallowed script, event handler, or :hover rule`);
  }
  if (/url\(\s*['"]?https?:/i.test(svg) || /@import\b/i.test(svg)) {
    throw new Error(`${name}: contains disallowed external URL reference`);
  }
  // Check tag balance outside CDATA
  const withoutCdata = svg.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const tagRegex = /<\/?([a-zA-Z][\w:-]*)(?:\s[^<>]*?)?(\/?)>/g;
  const stack = [];
  let match;
  while ((match = tagRegex.exec(withoutCdata)) !== null) {
    const full = match[0];
    const tag = match[1];
    const selfClosing = match[2] === '/';
    if (full.startsWith('</')) {
      const last = stack.pop();
      if (last !== tag) {
        throw new Error(`${name}: mismatched closing tag </${tag}> (expected </${last ?? 'none'}>)`);
      }
    } else if (!selfClosing) {
      stack.push(tag);
    }
  }
  if (stack.length > 0) {
    throw new Error(`${name}: unclosed SVG tags: ${stack.join(', ')}`);
  }
}
