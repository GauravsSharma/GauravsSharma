import crypto from 'node:crypto';
import { getAvatarPalette } from './avatar.mjs';
import { allocateLanguageSquares, computeStreaks } from './data.mjs';
import { renderIcon24 } from './icons.mjs';
import { layoutPixelText } from './pixelfont.mjs';
import {
  assertValidSvg,
  buildSvgDocument,
  escapeXml,
  renderCardFrame,
  renderSampleBadge,
  wrapLines,
} from './svg.mjs';

const LANGUAGE_COLORS = {
  TypeScript: '#3178C6',
  JavaScript: '#F1E05A',
  Python: '#3572A5',
  HTML: '#E34C26',
  CSS: '#563D7C',
  Shell: '#89E051',
  Go: '#00ADD8',
  Rust: '#DEA584',
  Java: '#B07219',
};

function shortHash(text) {
  return crypto.createHash('sha256').update(text).digest('hex').slice(0, 7);
}

function fmtShortDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function fmtCompactRange(startIso, endIso) {
  if (!startIso || !endIso) return 'No active days';
  const s = new Date(`${startIso}T00:00:00Z`);
  const e = new Date(`${endIso}T00:00:00Z`);
  const sameYear = s.getUTCFullYear() === e.getUTCFullYear();
  const sFmt = s.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
  const eFmt = e.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `${sFmt} - ${eFmt}`;
}

/**
 * 1. Header Card (1280 x 420)
 */
export async function renderHeaderCard({ config, avatar, mode, theme }) {
  const W = 1280;
  const H = 420;
  const palette = getAvatarPalette(mode, theme);

  // Left: 40x40 avatar grid
  const avSize = avatar.size;
  const avPitch = 8.5;
  const avSq = 7.2;
  const avX0 = 46;
  const avY0 = 40;

  const avRects = [];
  const maxBand = Math.floor(((avSize - 1) * 2) / 2);
  for (let y = 0; y < avSize; y++) {
    for (let x = 0; x < avSize; x++) {
      const shade = avatar.grid[y][x];
      const band = Math.floor((x + y) / 2);
      const rx = (avX0 + x * avPitch).toFixed(1);
      const ry = (avY0 + y * avPitch).toFixed(1);
      avRects.push(
        `<rect class="av d${band}" x="${rx}" y="${ry}" width="${avSq}" height="${avSq}" rx="1.6" fill="${palette[shade]}"/>`,
      );
    }
  }

  let bandCss = '';
  for (let b = 0; b <= maxBand; b++) {
    bandCss += `.d${b} { animation-delay: ${(b * 0.038).toFixed(3)}s; }\n`;
  }

  // Right: 5x7 pixel font on a 41x11 contribution grid
  const layout = layoutPixelText(config.headerName);
  const gridCols = Math.max(41, layout.cols + 6);
  const gridRows = 11;
  const offX = Math.floor((gridCols - layout.cols) / 2);
  const offY = Math.floor((gridRows - layout.rows) / 2);

  const nameSet = new Set(layout.pixels.map((p) => `${p.x + offX},${p.y + offY}`));
  const cellPitch = 19;
  const cellSize = 16;
  const gridWidth = gridCols * cellPitch - 3;
  const gridX0 = 436 + Math.round((800 - gridWidth) / 2);
  const gridY0 = 54;

  const baseCells = [];
  const ambientCells = [];
  const nameCells = [];
  const nameClipRects = [];

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const cx = gridX0 + c * cellPitch;
      const cy = gridY0 + r * cellPitch;
      baseCells.push(
        `<rect x="${cx}" y="${cy}" width="${cellSize}" height="${cellSize}" rx="3" fill="${theme.squares[0]}"/>`,
      );

      // Deterministic pseudo-random initial contribution state
      const h = ((c * 73856093) ^ (r * 19349663) ^ 0x9e3779b9) >>> 0;
      const roll = h % 100;
      if (roll < 30) {
        const ambShade = roll < 10 ? theme.squares[2] : theme.squares[1];
        ambientCells.push(
          `<rect class="amb" x="${cx}" y="${cy}" width="${cellSize}" height="${cellSize}" rx="3" fill="${ambShade}"/>`,
        );
      }

      if (nameSet.has(`${c},${r}`)) {
        nameCells.push(
          `<rect class="np nc${c}" x="${cx}" y="${cy}" width="${cellSize}" height="${cellSize}" rx="3" fill="${theme.squares[4]}"/>`,
        );
        nameClipRects.push(
          `<rect x="${cx}" y="${cy}" width="${cellSize}" height="${cellSize}" rx="3"/>`,
        );
      }
    }
  }

  let colDelayCss = '';
  for (let c = 0; c < gridCols; c++) {
    colDelayCss += `.nc${c} { animation-delay: ${(0.55 + c * 0.036).toFixed(3)}s; }\n`;
  }

  const infoY = 304;
  const roleText = config.role;
  const locText = config.location;
  const handleText = `@${config.username}`;
  const usedText = `${roleText}${locText}${handleText}LessMore`;

  const sweepColor = mode === 'light' ? '#FFF8F3' : '#FFFFFF';
  const gridHeight = gridRows * cellPitch - 3;

  const css = `
.av {
  transform-box: fill-box;
  transform-origin: center;
  animation: avPop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
${bandCss}
@keyframes avPop {
  0% { opacity: 0; transform: scale(0.25); }
  4% { opacity: 1; transform: scale(1.06); }
  7% { opacity: 1; transform: scale(1); }
  84% { opacity: 1; transform: scale(1); }
  92% { opacity: 0; transform: scale(0.35); }
  100% { opacity: 0; transform: scale(0.35); }
}

.amb {
  opacity: 0.14;
  animation: ambFade 12s ease-in-out infinite both;
}
@keyframes ambFade {
  0% { opacity: 0.95; }
  8% { opacity: 0.95; }
  18% { opacity: 0.14; }
  83% { opacity: 0.14; }
  91% { opacity: 0; }
  96% { opacity: 0.95; }
  100% { opacity: 0.95; }
}

.np {
  transform-box: fill-box;
  transform-origin: center;
  animation: namePop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
${colDelayCss}
@keyframes namePop {
  0% { opacity: 0; transform: scale(0.35); }
  4% { opacity: 1; transform: scale(1.1); }
  7% { opacity: 1; transform: scale(1); }
  84% { opacity: 1; transform: scale(1); }
  92% { opacity: 0; transform: scale(0.35); }
  100% { opacity: 0; transform: scale(0.35); }
}

.sweepBand {
  opacity: 0;
  animation: lightSweep 12s ease-in-out infinite;
}
@keyframes lightSweep {
  0%, 18% { opacity: 0; transform: translateX(-220px); }
  21% { opacity: 0.55; }
  31% { opacity: 0.55; }
  34% { opacity: 0; transform: translateX(${gridWidth + 120}px); }
  100% { opacity: 0; transform: translateX(${gridWidth + 120}px); }
}

.metaReveal {
  animation: metaPop 12s ease-out infinite both;
}
@keyframes metaPop {
  0%, 6% { opacity: 0; transform: translateY(6px); }
  12%, 84% { opacity: 1; transform: translateY(0); }
  92%, 100% { opacity: 0; transform: translateY(4px); }
}
`;

  const legendSquares = theme.squares
    .map(
      (color, idx) =>
        `<rect x="${gridX0 + gridWidth - 108 + idx * 14}" y="${infoY + 49}" width="11" height="11" rx="2" fill="${color}"/>`,
    )
    .join('');

  const body = `
  <defs>
    <clipPath id="name-clip">
      ${nameClipRects.join('\n      ')}
    </clipPath>
    <linearGradient id="sweep-grad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${sweepColor}" stop-opacity="0"/>
      <stop offset="50%" stop-color="${sweepColor}" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="${sweepColor}" stop-opacity="0"/>
    </linearGradient>
  </defs>
  ${renderCardFrame(W, H, theme, 16)}
  <g>${avRects.join('')}</g>
  <g>${baseCells.join('')}</g>
  <g>${ambientCells.join('')}</g>
  <g>${nameCells.join('')}</g>
  <g clip-path="url(#name-clip)">
    <rect class="sweepBand" x="${gridX0}" y="${gridY0 - 6}" width="180" height="${gridHeight + 12}" fill="url(#sweep-grad)"/>
  </g>
  <g class="metaReveal">
    <rect x="${gridX0}" y="${infoY + 6}" width="14" height="14" rx="3" fill="${theme.squares[4]}"/>
    <text x="${gridX0 + 26}" y="${infoY + 21}" font-size="25" font-weight="700" fill="${theme.text}">${escapeXml(roleText)}</text>
    <rect x="${gridX0}" y="${infoY + 48}" width="10" height="10" rx="2" fill="${theme.squares[2]}"/>
    <text x="${gridX0 + 20}" y="${infoY + 58}" font-size="15" font-weight="400" fill="${theme.secondaryText}">${escapeXml(locText)}</text>
    <rect x="${gridX0 + 26 + locText.length * 9 + 10}" y="${infoY + 51}" width="5" height="5" rx="1" fill="${theme.squares[3]}"/>
    <text x="${gridX0 + 26 + locText.length * 9 + 25}" y="${infoY + 58}" font-size="15" font-weight="400" fill="${theme.secondaryText}">${escapeXml(handleText)}</text>
    <text x="${gridX0 + gridWidth - 144}" y="${infoY + 58}" font-size="11" font-weight="400" fill="${theme.secondaryText}">Less</text>
    ${legendSquares}
    <text x="${gridX0 + gridWidth - 32}" y="${infoY + 58}" font-size="11" font-weight="400" fill="${theme.secondaryText}">More</text>
  </g>
`;

  const svg = await buildSvgDocument({
    width: W,
    height: H,
    label: `${config.headerName} - ${config.role}`,
    usedText,
    css,
    body,
  });
  assertValidSvg(svg, `header-${mode}.svg`);
  return svg;
}

/**
 * 2. About Card (git log --graph panel, 1280 x 308)
 */
export async function renderAboutCard({ config, mode, theme }) {
  const W = 1280;
  const commits = config.about ?? [];
  const rowH = 54;
  const startY = 104;
  const H = startY + Math.max(1, commits.length) * rowH + 22;

  const branchX = 56;
  const lineStartY = startY;
  const lineEndY = startY + Math.max(0, commits.length - 1) * rowH;
  const lineLen = Math.max(1, lineEndY - lineStartY);

  let usedText = `$ git log --graph --oneline ${commits.length} commits (HEAD -> main)`;
  const rows = [];

  for (let i = 0; i < commits.length; i++) {
    const item = commits[i];
    const hash = shortHash(`${item.message}|${item.date}`);
    const y = startY + i * rowH;
    const isHead = i === 0;
    const nodeColor = isHead ? theme.squares[4] : theme.squares[Math.max(1, 4 - i)];
    const delay = (0.2 + i * 0.34).toFixed(2);

    const headBadge = isHead
      ? `<rect x="172" y="${y - 13}" width="122" height="22" rx="4" fill="${theme.squares[0]}" stroke="${theme.squares[3]}" stroke-width="1"/>
         <text x="233" y="${y + 2}" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.squares[4]}">(HEAD -&gt; main)</text>`
      : '';

    const msgX = isHead ? 308 : 172;
    usedText += `${hash}${item.message}${item.date}`;

    rows.push(`
      <g class="commitRow" style="animation-delay:${delay}s">
        <rect x="${branchX - 7}" y="${y - 7}" width="14" height="14" rx="3" fill="${nodeColor}" stroke="${theme.card}" stroke-width="2"/>
        <text x="86" y="${y + 5}" font-size="14" font-weight="700" fill="${theme.squares[isHead ? 4 : 3]}">${hash}</text>
        ${headBadge}
        <text x="${msgX}" y="${y + 5}" font-size="15.5" font-weight="${isHead ? 700 : 400}" fill="${theme.text}">${escapeXml(item.message)}</text>
        <rect x="1174" y="${y - 12}" width="64" height="22" rx="4" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="1206" y="${y + 3}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${theme.secondaryText}">${escapeXml(item.date)}</text>
      </g>
    `);
  }

  const css = `
.branchLine {
  stroke-dasharray: ${lineLen};
  stroke-dashoffset: 0;
  animation: drawBranch 12s ease-out infinite both;
}
@keyframes drawBranch {
  0% { stroke-dashoffset: ${lineLen}; opacity: 0; }
  2% { opacity: 1; }
  14% { stroke-dashoffset: 0; opacity: 1; }
  84% { stroke-dashoffset: 0; opacity: 1; }
  92% { stroke-dashoffset: ${lineLen}; opacity: 0; }
  100% { stroke-dashoffset: ${lineLen}; opacity: 0; }
}
.commitRow {
  animation: commitIn 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
@keyframes commitIn {
  0% { opacity: 0; transform: translateX(-8px); }
  5% { opacity: 1; transform: translateX(0); }
  84% { opacity: 1; transform: translateX(0); }
  92% { opacity: 0; transform: translateX(-6px); }
  100% { opacity: 0; transform: translateX(-6px); }
}
`;

  const body = `
  ${renderCardFrame(W, H, theme, 16)}
  <rect x="38" y="28" width="12" height="12" rx="2.5" fill="${theme.squares[4]}"/>
  <text x="60" y="39" font-size="15" font-weight="700" fill="${theme.text}">$ git log --graph --oneline</text>
  <rect x="1144" y="24" width="94" height="24" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
  <text x="1191" y="40" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.secondaryText}">${commits.length} commits</text>
  <line x1="38" y1="62" x2="1242" y2="62" stroke="${theme.border}" stroke-width="1"/>
  <line class="branchLine" x1="${branchX}" y1="${lineStartY}" x2="${branchX}" y2="${lineEndY}" stroke="${theme.squares[3]}" stroke-width="3" stroke-linecap="round"/>
  ${rows.join('\n')}
`;

  const svg = await buildSvgDocument({
    width: W,
    height: H,
    label: 'About timeline - git log',
    usedText,
    css,
    body,
  });
  assertValidSvg(svg, `about-${mode}.svg`);
  return svg;
}

/**
 * 3. Stack Card (8 square tiles per row, 1280 wide)
 */
export async function renderStackCard({ config, mode, theme }) {
  const W = 1280;
  const stack = config.stack ?? [];
  const cols = 8;
  const rows = Math.max(1, Math.ceil(stack.length / cols));
  const tile = 136;
  const gap = 16;
  const padX = 40;
  const topY = 70;
  const H = topY + rows * tile + (rows - 1) * gap + 32;

  let usedText = `$ ls ./stack ${stack.length} tools`;
  const tiles = [];

  for (let i = 0; i < stack.length; i++) {
    const name = stack[i];
    usedText += name;
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = padX + c * (tile + gap);
    const y = topY + r * (tile + gap);
    const delay = (i * 0.085).toFixed(3);
    const accentShade = theme.squares[4 - (i % 3)];
    const iconMarkup = renderIcon24(name, theme.text);

    tiles.push(`
      <g class="stackTile" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="12" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>
        <rect x="${x + tile - 16}" y="${y + 10}" width="6" height="6" rx="1.5" fill="${accentShade}"/>
        <g transform="translate(${x + 47}, ${y + 30}) scale(1.75)">
          ${iconMarkup}
        </g>
        <text x="${x + tile / 2}" y="${y + 108}" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.text}">${escapeXml(name)}</text>
      </g>
    `);
  }

  const css = `
.stackTile {
  transform-box: fill-box;
  transform-origin: center;
  animation: tileFlip 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
@keyframes tileFlip {
  0% { opacity: 0; transform: scaleX(0.06) scaleY(0.92); }
  5% { opacity: 1; transform: scaleX(1.03) scaleY(1); }
  8% { opacity: 1; transform: scaleX(1) scaleY(1); }
  84% { opacity: 1; transform: scaleX(1) scaleY(1); }
  92% { opacity: 0; transform: scaleX(0.06) scaleY(0.92); }
  100% { opacity: 0; transform: scaleX(0.06) scaleY(0.92); }
}
`;

  const body = `
  ${renderCardFrame(W, H, theme, 16)}
  <rect x="40" y="28" width="12" height="12" rx="2.5" fill="${theme.squares[4]}"/>
  <text x="62" y="39" font-size="15" font-weight="700" fill="${theme.text}">$ ls ./stack</text>
  <rect x="1152" y="24" width="88" height="24" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
  <text x="1196" y="40" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.secondaryText}">${stack.length} tools</text>
  ${tiles.join('\n')}
`;

  const svg = await buildSvgDocument({
    width: W,
    height: H,
    label: 'Technology stack',
    usedText,
    css,
    body,
  });
  assertValidSvg(svg, `stack-${mode}.svg`);
  return svg;
}

/**
 * 4. Stats Card (630 x 360, half width)
 */
export async function renderStatsCard({ config, data, mode, theme }) {
  const W = 630;
  const H = 360;
  const stats = data.stats ?? { commits: 0, prs: 0, issues: 0, stars: 0, repos: 0 };
  const items = [
    { label: 'Commits', value: stats.commits ?? 0 },
    { label: 'PRs', value: stats.prs ?? 0 },
    { label: 'Issues', value: stats.issues ?? 0 },
    { label: 'Stars', value: stats.stars ?? 0 },
    { label: 'Repos', value: stats.repos ?? 0 },
  ];

  const maxSlots = 10;
  const maxLog = Math.max(2.6, ...items.map((it) => Math.log10((it.value ?? 0) + 1)));
  const slotW = 48;
  const slotH = 14;
  const slotGap = 4;
  const pitch = slotH + slotGap;
  const baseY = 294; // bottom of lowest block is baseY
  const colPitch = 112;
  const firstCenterX = 91;

  let usedText = `$ gh stats @${config.username} Sample data`;
  const towers = [];

  for (let c = 0; c < items.length; c++) {
    const it = items[c];
    const val = Math.max(0, Math.round(it.value));
    const blocks =
      val === 0
        ? 0
        : Math.max(1, Math.min(maxSlots, Math.round((Math.log10(val + 1) / maxLog) * maxSlots)));
    const cx = firstCenterX + c * colPitch;
    const x = cx - slotW / 2;
    const valStr = val.toLocaleString('en-US');
    usedText += `${it.label}${valStr}`;

    const slotEls = [];
    for (let s = 0; s < maxSlots; s++) {
      const y = baseY - (s + 1) * pitch + slotGap;
      slotEls.push(
        `<rect x="${x}" y="${y}" width="${slotW}" height="${slotH}" rx="3" fill="${theme.squares[0]}"/>`,
      );
    }

    const filledEls = [];
    for (let s = 0; s < blocks; s++) {
      const y = baseY - (s + 1) * pitch + slotGap;
      const shadeIdx = Math.min(4, Math.max(1, Math.ceil(((s + 1) / maxSlots) * 4)));
      const delay = (0.12 + c * 0.14 + s * 0.065).toFixed(3);
      filledEls.push(
        `<rect class="dropBlock" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${slotW}" height="${slotH}" rx="3" fill="${theme.squares[shadeIdx]}"/>`,
      );
    }

    const topBlockY = baseY - Math.max(1, blocks) * pitch + slotGap;
    const labelDelay = (0.12 + c * 0.14 + blocks * 0.065 + 0.08).toFixed(3);

    towers.push(`
      <g>
        ${slotEls.join('')}
        ${filledEls.join('')}
        <text class="statNum" style="animation-delay:${labelDelay}s" x="${cx}" y="${topBlockY - 10}" text-anchor="middle" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(valStr)}</text>
        <text x="${cx}" y="${baseY + 28}" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.secondaryText}">${escapeXml(it.label)}</text>
      </g>
    `);
  }

  const css = `
.dropBlock {
  animation: blockDrop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
@keyframes blockDrop {
  0% { opacity: 0; transform: translateY(-28px); }
  5% { opacity: 1; transform: translateY(2px); }
  7% { opacity: 1; transform: translateY(0); }
  84% { opacity: 1; transform: translateY(0); }
  92% { opacity: 0; transform: translateY(10px); }
  100% { opacity: 0; transform: translateY(-28px); }
}
.statNum {
  animation: numPop 12s ease-out infinite both;
}
@keyframes numPop {
  0% { opacity: 0; transform: translateY(-6px); }
  4%, 84% { opacity: 1; transform: translateY(0); }
  92%, 100% { opacity: 0; transform: translateY(-4px); }
}
`;

  const topRight = data.isSample
    ? renderSampleBadge(W - 124, 24, theme)
    : `<text x="${W - 28}" y="39" text-anchor="end" font-size="12" font-weight="700" fill="${theme.secondaryText}">@${escapeXml(config.username)}</text>`;

  const body = `
  ${renderCardFrame(W, H, theme, 16)}
  <rect x="28" y="28" width="12" height="12" rx="2.5" fill="${theme.squares[4]}"/>
  <text x="48" y="39" font-size="15" font-weight="700" fill="${theme.text}">$ gh stats</text>
  ${topRight}
  <line x1="28" y1="58" x2="${W - 28}" y2="58" stroke="${theme.border}" stroke-width="1"/>
  ${towers.join('\n')}
`;

  const svg = await buildSvgDocument({
    width: W,
    height: H,
    label: 'GitHub stats',
    usedText,
    css,
    body,
  });
  assertValidSvg(svg, `stats-${mode}.svg`);
  return svg;
}

/**
 * 5. Languages Card (630 x 360, half width, 10x10 1% grid + legend)
 */
export async function renderLanguagesCard({ data, mode, theme }) {
  const W = 630;
  const H = 360;
  const buckets = allocateLanguageSquares(data.languages);
  const bucketPalette = [
    theme.squares[4],
    theme.squares[3],
    theme.squares[2],
    theme.squares[1],
    mode === 'light' ? '#D6B6B0' : '#4C2D30',
  ];

  // Expand buckets into 100 individual cell colors
  const cellColors = [];
  for (let b = 0; b < buckets.length; b++) {
    const color = bucketPalette[b % bucketPalette.length];
    for (let k = 0; k < buckets[b].squares; k++) {
      cellColors.push(color);
    }
  }
  while (cellColors.length < 100) cellColors.push(theme.squares[0]);

  const gridX0 = 36;
  const gridY0 = 84;
  const cell = 19;
  const pitch = 23;
  const cells = [];

  for (let i = 0; i < 100; i++) {
    const row = Math.floor(i / 10);
    const col = i % 10;
    const x = gridX0 + col * pitch;
    const y = gridY0 + row * pitch;
    const delay = (i * 0.02).toFixed(3);
    cells.push(
      `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3.5" fill="${theme.squares[0]}"/>`,
    );
    cells.push(
      `<rect class="langSq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3.5" fill="${cellColors[i]}"/>`,
    );
  }

  let usedText = '$ langs --top 100% = 10x10 Sample data';
  const legendRows = [];
  const legX = 298;
  const legY0 = 92;
  const legGap = 44;

  for (let b = 0; b < buckets.length; b++) {
    const item = buckets[b];
    const color = bucketPalette[b % bucketPalette.length];
    const y = legY0 + b * legGap;
    const pctStr = `${item.percent.toFixed(1)}%`;
    const sqStr = `${item.squares}%`;
    usedText += `${item.name}${pctStr}${sqStr}`;
    const delay = (0.15 + b * 0.28).toFixed(2);

    legendRows.push(`
      <g class="legRow" style="animation-delay:${delay}s">
        <rect x="${legX}" y="${y}" width="16" height="16" rx="3.5" fill="${color}"/>
        <text x="${legX + 26}" y="${y + 13}" font-size="14" font-weight="700" fill="${theme.text}">${escapeXml(item.name)}</text>
        <text x="${W - 32}" y="${y + 13}" text-anchor="end" font-size="13.5" font-weight="700" fill="${theme.secondaryText}">${pctStr}</text>
        <line x1="${legX}" y1="${y + 27}" x2="${W - 32}" y2="${y + 27}" stroke="${theme.border}" stroke-width="1" stroke-dasharray="2 4"/>
      </g>
    `);
  }

  const css = `
.langSq {
  transform-box: fill-box;
  transform-origin: center;
  animation: sqPop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
@keyframes sqPop {
  0% { opacity: 0; transform: scale(0.25); }
  4% { opacity: 1; transform: scale(1.08); }
  7% { opacity: 1; transform: scale(1); }
  84% { opacity: 1; transform: scale(1); }
  92% { opacity: 0; transform: scale(0.3); }
  100% { opacity: 0; transform: scale(0.3); }
}
.legRow {
  animation: legIn 12s ease-out infinite both;
}
@keyframes legIn {
  0% { opacity: 0; transform: translateX(8px); }
  5%, 84% { opacity: 1; transform: translateX(0); }
  92%, 100% { opacity: 0; transform: translateX(6px); }
}
`;

  const topRight = data.isSample
    ? renderSampleBadge(W - 124, 24, theme)
    : `<text x="${W - 28}" y="39" text-anchor="end" font-size="12" font-weight="700" fill="${theme.secondaryText}">1 square = 1%</text>`;

  const body = `
  ${renderCardFrame(W, H, theme, 16)}
  <rect x="28" y="28" width="12" height="12" rx="2.5" fill="${theme.squares[4]}"/>
  <text x="48" y="39" font-size="15" font-weight="700" fill="${theme.text}">$ langs --top</text>
  ${topRight}
  <line x1="28" y1="58" x2="${W - 28}" y2="58" stroke="${theme.border}" stroke-width="1"/>
  ${cells.join('\n')}
  ${legendRows.join('\n')}
  <text x="${gridX0 + 113}" y="334" text-anchor="middle" font-size="11.5" font-weight="400" fill="${theme.secondaryText}">1 square = 1% of code</text>
`;

  const svg = await buildSvgDocument({
    width: W,
    height: H,
    label: 'Top languages 10x10 breakdown',
    usedText,
    css,
    body,
  });
  assertValidSvg(svg, `languages-${mode}.svg`);
  return svg;
}

/**
 * 6. Streak Card (1280 x 296)
 */
export async function renderStreakCard({ data, mode, theme }) {
  const W = 1280;
  const H = 296;
  const calendar = data.calendar ?? { totalContributions: 0, weeks: [] };
  const weeks = (calendar.weeks ?? []).slice(-53);
  const streaks = computeStreaks(calendar);

  const levelMap = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4,
  };

  const graphX0 = 38;
  const graphY0 = 104;
  const cell = 13;
  const pitch = 16;

  // Month headers
  const monthLabels = [];
  let lastMonth = -1;
  let lastLabelX = -100;
  const monthsText = [];
  for (let w = 0; w < weeks.length; w++) {
    const firstDay = weeks[w]?.contributionDays?.[0];
    if (!firstDay) continue;
    const d = new Date(`${firstDay.date}T00:00:00Z`);
    const m = d.getUTCMonth();
    const x = graphX0 + w * pitch;
    if (m !== lastMonth && x - lastLabelX >= 42) {
      const mName = d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
      monthsText.push(mName);
      monthLabels.push(
        `<text x="${x}" y="${graphY0 - 12}" font-size="11.5" font-weight="400" fill="${theme.secondaryText}">${mName}</text>`,
      );
      lastMonth = m;
      lastLabelX = x;
    }
  }

  // Chronological longest streak index lookup for sequential highlight animation
  const longestOrdered = Array.from(streaks.longest.dates).sort();
  const streakIdxByDate = new Map(longestOrdered.map((dt, idx) => [dt, idx]));
  const streakCount = Math.max(1, longestOrdered.length);
  const streakStep = Math.min(0.08, 1.35 / streakCount);

  const calRects = [];
  const streakRects = [];

  for (let w = 0; w < weeks.length; w++) {
    const weekDelay = (w * 0.024).toFixed(3);
    for (const day of weeks[w]?.contributionDays ?? []) {
      const row = day.weekday ?? new Date(`${day.date}T00:00:00Z`).getUTCDay();
      const x = graphX0 + w * pitch;
      const y = graphY0 + row * pitch;
      const lvl = levelMap[day.contributionLevel] ?? (day.contributionCount > 0 ? 2 : 0);
      // Reserve brightest shade highlight contrast for longest streak if needed
      const fillShade = lvl === 4 && streaks.longest.dates.has(day.date) ? theme.squares[3] : theme.squares[lvl];
      calRects.push(
        `<rect class="calDay" style="animation-delay:${weekDelay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${fillShade}"/>`,
      );

      if (streaks.longest.dates.has(day.date)) {
        const sIdx = streakIdxByDate.get(day.date) ?? 0;
        const sDelay = (1.45 + sIdx * streakStep).toFixed(3);
        streakRects.push(
          `<rect class="streakDay" style="animation-delay:${sDelay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.squares[4]}" stroke="${theme.text}" stroke-width="1.3"/>`,
        );
      }
    }
  }

  // Right side stats
  const panelX = 910;
  const panelW = 332;
  const totalStr = streaks.totalContributions.toLocaleString('en-US');
  const totalRange = fmtCompactRange(streaks.firstDate, streaks.lastDate);
  const curStr = `${streaks.current.length} ${streaks.current.length === 1 ? 'day' : 'days'}`;
  const curRange =
    streaks.current.length > 0
      ? fmtCompactRange(streaks.current.startDate, streaks.current.endDate)
      : 'No active streak';
  const longStr = `${streaks.longest.length} ${streaks.longest.length === 1 ? 'day' : 'days'}`;
  const longRange =
    streaks.longest.length > 0
      ? fmtCompactRange(streaks.longest.startDate, streaks.longest.endDate)
      : 'None';

  const boxes = [
    {
      title: 'Total Contributions',
      value: totalStr,
      sub: totalRange,
      highlight: false,
      delay: '0.40s',
    },
    {
      title: 'Current Streak',
      value: curStr,
      sub: curRange,
      highlight: false,
      delay: '0.70s',
    },
    {
      title: 'Longest Streak',
      value: longStr,
      sub: longRange,
      highlight: true,
      delay: '1.45s',
    },
  ];

  let usedText = `$ gh streak Sample data Longest streak highlighted ${monthsText.join('')}`;
  const boxEls = boxes.map((b, idx) => {
    const by = 78 + idx * 66;
    usedText += `${b.title}${b.value}${b.sub}`;
    return `
      <g class="streakBox" style="animation-delay:${b.delay}">
        <rect x="${panelX}" y="${by}" width="${panelW}" height="56" rx="8" fill="${b.highlight ? theme.squares[0] : theme.card}" stroke="${b.highlight ? theme.squares[4] : theme.border}" stroke-width="${b.highlight ? '1.8' : '1.2'}"/>
        <text x="${panelX + 14}" y="${by + 22}" font-size="11.5" font-weight="700" fill="${b.highlight ? theme.squares[4] : theme.secondaryText}">${escapeXml(b.title)}</text>
        <text x="${panelX + 14}" y="${by + 42}" font-size="12" font-weight="400" fill="${theme.secondaryText}">${escapeXml(b.sub)}</text>
        <text x="${panelX + panelW - 14}" y="${by + 36}" text-anchor="end" font-size="20" font-weight="700" fill="${theme.text}">${escapeXml(b.value)}</text>
      </g>
    `;
  });

  const css = `
.calDay {
  transform-box: fill-box;
  transform-origin: center;
  animation: calPop 13s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
@keyframes calPop {
  0% { opacity: 0; transform: scale(0.3); }
  4%, 85% { opacity: 1; transform: scale(1); }
  93%, 100% { opacity: 0; transform: scale(0.3); }
}
.streakDay {
  transform-box: fill-box;
  transform-origin: center;
  animation: streakLit 13s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
@keyframes streakLit {
  0% { opacity: 0; transform: scale(0.4); }
  3% { opacity: 1; transform: scale(1.18); }
  6%, 85% { opacity: 1; transform: scale(1); }
  93%, 100% { opacity: 0; transform: scale(0.4); }
}
.streakBox {
  animation: boxSlide 13s ease-out infinite both;
}
@keyframes boxSlide {
  0% { opacity: 0; transform: translateX(8px); }
  5%, 85% { opacity: 1; transform: translateX(0); }
  93%, 100% { opacity: 0; transform: translateX(6px); }
}
`;

  const topRight = data.isSample
    ? renderSampleBadge(W - 134, 22, theme)
    : `<text x="${W - 38}" y="38" text-anchor="end" font-size="12" font-weight="700" fill="${theme.secondaryText}">${escapeXml(totalRange)}</text>`;

  const body = `
  ${renderCardFrame(W, H, theme, 16)}
  <rect x="38" y="26" width="12" height="12" rx="2.5" fill="${theme.squares[4]}"/>
  <text x="58" y="37" font-size="15" font-weight="700" fill="${theme.text}">$ gh streak</text>
  ${topRight}
  <line x1="38" y1="56" x2="${W - 38}" y2="56" stroke="${theme.border}" stroke-width="1"/>
  ${monthLabels.join('')}
  <g>${calRects.join('')}</g>
  <g>${streakRects.join('')}</g>
  <rect x="${graphX0}" y="${graphY0 + 132}" width="11" height="11" rx="2" fill="${theme.squares[4]}" stroke="${theme.text}" stroke-width="1.2"/>
  <text x="${graphX0 + 18}" y="${graphY0 + 142}" font-size="11.5" font-weight="400" fill="${theme.secondaryText}">Longest streak highlighted</text>
  ${boxEls.join('\n')}
`;

  const svg = await buildSvgDocument({
    width: W,
    height: H,
    label: 'Contribution graph and streaks',
    usedText,
    css,
    body,
  });
  assertValidSvg(svg, `streak-${mode}.svg`);
  return svg;
}

/**
 * 7a. Projects Heading Card (1280 x 72)
 */
export async function renderProjectsHeadingCard({ config, mode, theme }) {
  const W = 1280;
  const H = 72;
  const count = (config.projects ?? []).length;
  const usedText = `$ ls ./projects ${count} featured repositories`;

  const dots = Array.from({ length: 8 }, (_, i) => {
    const x = 1094 + i * 18;
    const delay = (0.2 + i * 0.07).toFixed(2);
    const shade = theme.squares[Math.min(4, Math.floor(i / 2) + 1)];
    return `<rect class="hdSq" style="animation-delay:${delay}s" x="${x}" y="30" width="12" height="12" rx="2.5" fill="${shade}"/>`;
  }).join('');

  const css = `
.hdSq {
  transform-box: fill-box;
  transform-origin: center;
  animation: hdPop 11s ease-out infinite both;
}
@keyframes hdPop {
  0% { opacity: 0; transform: scale(0.25); }
  5%, 84% { opacity: 1; transform: scale(1); }
  92%, 100% { opacity: 0; transform: scale(0.25); }
}
`;

  const body = `
  ${renderCardFrame(W, H, theme, 14)}
  <rect x="38" y="24" width="10" height="10" rx="2" fill="${theme.squares[4]}"/>
  <rect x="52" y="24" width="10" height="10" rx="2" fill="${theme.squares[2]}"/>
  <rect x="38" y="38" width="10" height="10" rx="2" fill="${theme.squares[2]}"/>
  <rect x="52" y="38" width="10" height="10" rx="2" fill="${theme.squares[3]}"/>
  <text x="76" y="42" font-size="16" font-weight="700" fill="${theme.text}">$ ls ./projects</text>
  <text x="260" y="42" font-size="13.5" font-weight="400" fill="${theme.secondaryText}">${count} featured repositories</text>
  ${dots}
`;

  const svg = await buildSvgDocument({
    width: W,
    height: H,
    label: 'Projects section header',
    usedText,
    css,
    body,
  });
  assertValidSvg(svg, `projects-heading-${mode}.svg`);
  return svg;
}

/**
 * 7b. Individual Project Card (630 x 236)
 */
export async function renderProjectCard({ project, index, mode, theme }) {
  const W = 630;
  const H = 236;
  const descLines = wrapLines(project.description, 56).slice(0, 3);
  const lang = project.language ?? 'TODO';
  const tags = (project.tags ?? []).slice(0, 3);
  const langColor = LANGUAGE_COLORS[lang] ?? theme.squares[3];
  const isTodo = !/^https?:\/\//i.test(project.link ?? '');

  let usedText = `${project.name}${descLines.join('')}${lang}${tags.join('')}`;

  const descMarkup = descLines
    .map(
      (line, idx) =>
        `<text x="30" y="${96 + idx * 23}" font-size="14" font-weight="400" fill="${theme.secondaryText}">${escapeXml(line)}</text>`,
    )
    .join('\n');

  // Right-aligned tags on bottom row
  let tagCursorX = W - 28;
  const tagEls = [];
  for (let t = tags.length - 1; t >= 0; t--) {
    const tag = String(tags[t]);
    const tagW = Math.max(48, tag.length * 7.8 + 20);
    tagCursorX -= tagW;
    const delay = (0.35 + t * 0.1).toFixed(2);
    tagEls.push(`
      <g class="projItem" style="animation-delay:${delay}s">
        <rect x="${tagCursorX}" y="182" width="${tagW}" height="24" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${tagCursorX + tagW / 2}" y="198" text-anchor="middle" font-size="11.5" font-weight="700" fill="${theme.secondaryText}">${escapeXml(tag)}</text>
      </g>
    `);
    tagCursorX -= 8;
  }

  const cornerSquares = [0, 1, 2].map((s) => {
    const sx = W - (isTodo ? 76 : 96) + s * 14;
    const delay = (0.1 + s * 0.08 + index * 0.05).toFixed(2);
    return `<rect class="projSq" style="animation-delay:${delay}s" x="${sx}" y="30" width="10" height="10" rx="2" fill="${theme.squares[s + 2]}"/>`;
  });
  const arrowIcon = isTodo
    ? ''
    : `<path d="M ${W - 38} 39 L ${W - 28} 29 M ${W - 36} 29 L ${W - 28} 29 L ${W - 28} 37" fill="none" stroke="${theme.secondaryText}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;

  const css = `
.projSq {
  transform-box: fill-box;
  transform-origin: center;
  animation: projPop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
@keyframes projPop {
  0% { opacity: 0; transform: scale(0.25); }
  5%, 84% { opacity: 1; transform: scale(1); }
  92%, 100% { opacity: 0; transform: scale(0.25); }
}
.projItem {
  animation: projSlide 12s ease-out infinite both;
}
@keyframes projSlide {
  0% { opacity: 0; transform: translateY(6px); }
  6%, 84% { opacity: 1; transform: translateY(0); }
  92%, 100% { opacity: 0; transform: translateY(4px); }
}
`;

  const body = `
  ${renderCardFrame(W, H, theme, 16)}
  <g class="projItem" style="animation-delay:0.08s">
    <rect x="30" y="28" width="14" height="14" rx="3" fill="${theme.squares[4]}"/>
    <text x="54" y="42" font-size="21" font-weight="700" fill="${theme.text}">${escapeXml(project.name)}</text>
  </g>
  ${cornerSquares.join('')}
  ${arrowIcon}
  <line x1="30" y1="60" x2="${W - 30}" y2="60" stroke="${theme.border}" stroke-width="1"/>
  <g class="projItem" style="animation-delay:0.20s">
    ${descMarkup}
  </g>
  <g class="projItem" style="animation-delay:0.30s">
    <rect x="30" y="188" width="11" height="11" rx="2.5" fill="${langColor}"/>
    <text x="48" y="198" font-size="13" font-weight="700" fill="${theme.text}">${escapeXml(lang)}</text>
  </g>
  ${tagEls.join('\n')}
`;

  const svg = await buildSvgDocument({
    width: W,
    height: H,
    label: `Project ${project.name}: ${project.description}`,
    usedText,
    css,
    body,
  });
  assertValidSvg(svg, `project-${index + 1}-${mode}.svg`);
  return svg;
}

/**
 * 8. Link Button Card (300 x 84)
 */
export async function renderLinkCard({ link, index, mode, theme }) {
  const W = 300;
  const H = 84;
  const usedText = `${link.label}${link.handle}`;
  const iconMarkup = renderIcon24(link.icon ?? link.label, theme.squares[4]);

  const cornerDots = [
    [270, 14, theme.squares[4], 0.1],
    [280, 14, theme.squares[2], 0.16],
    [270, 24, theme.squares[2], 0.16],
    [280, 24, theme.squares[3], 0.22],
  ].map(
    ([x, y, fill, d]) =>
      `<rect class="lnkSq" style="animation-delay:${(d + index * 0.06).toFixed(2)}s" x="${x}" y="${y}" width="7" height="7" rx="1.5" fill="${fill}"/>`,
  );

  const css = `
.lnkSq {
  transform-box: fill-box;
  transform-origin: center;
  animation: lnkPop 11s ease-out infinite both;
}
@keyframes lnkPop {
  0% { opacity: 0; transform: scale(0.25); }
  5%, 84% { opacity: 1; transform: scale(1); }
  92%, 100% { opacity: 0; transform: scale(0.25); }
}
.lnkBody {
  animation: lnkFade 11s ease-out infinite both;
}
@keyframes lnkFade {
  0% { opacity: 0; transform: translateX(-6px); }
  6%, 84% { opacity: 1; transform: translateX(0); }
  92%, 100% { opacity: 0; transform: translateX(-4px); }
}
`;

  const handleSize = link.handle.length > 24 ? '10.2' : '11.5';

  const body = `
  ${renderCardFrame(W, H, theme, 12)}
  <g class="lnkBody" style="animation-delay:${(index * 0.08).toFixed(2)}s">
    <rect x="16" y="19" width="46" height="46" rx="9" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.2"/>
    <g transform="translate(27, 30)">
      ${iconMarkup}
    </g>
    <text x="74" y="38" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(link.label)}</text>
    <text x="74" y="56" font-size="${handleSize}" font-weight="400" fill="${theme.secondaryText}">${escapeXml(link.handle)}</text>
  </g>
  ${cornerDots.join('')}
`;

  const svg = await buildSvgDocument({
    width: W,
    height: H,
    label: `${link.label}: ${link.handle}`,
    usedText,
    css,
    body,
  });
  assertValidSvg(svg, `link-${link.icon}-${mode}.svg`);
  return svg;
}

/**
 * 9. Footer Card (1280 x 96)
 */
export async function renderFooterCard({ mode, theme }) {
  const W = 1280;
  const H = 96;
  const cmdText = '$ git push origin main';
  const doneText = 'Everything up-to-date';
  const usedText = `${cmdText}${doneText}`;

  const barCount = 30;
  const barX0 = 360;
  const barY = 41;
  const barPitch = 18;
  const barSize = 14;
  const barEls = [];

  for (let i = 0; i < barCount; i++) {
    const x = barX0 + i * barPitch;
    const shadeIdx = Math.min(4, Math.max(1, Math.ceil(((i + 1) / barCount) * 4)));
    const delay = (0.35 + i * 0.055).toFixed(3);
    barEls.push(
      `<rect x="${x}" y="${barY}" width="${barSize}" height="${barSize}" rx="3" fill="${theme.squares[0]}"/>`,
    );
    barEls.push(
      `<rect class="ftSq" style="animation-delay:${delay}s" x="${x}" y="${barY}" width="${barSize}" height="${barSize}" rx="3" fill="${theme.squares[shadeIdx]}"/>`,
    );
  }

  const css = `
.ftCmd {
  animation: ftFade 12s ease-out infinite both;
}
.ftSq {
  transform-box: fill-box;
  transform-origin: center;
  animation: ftPop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
.ftDone {
  animation: ftDoneIn 12s ease-out infinite both;
}
@keyframes ftFade {
  0% { opacity: 0; transform: translateX(-6px); }
  4%, 84% { opacity: 1; transform: translateX(0); }
  92%, 100% { opacity: 0; transform: translateX(-6px); }
}
@keyframes ftPop {
  0% { opacity: 0; transform: scale(0.25); }
  4% { opacity: 1; transform: scale(1.1); }
  7%, 84% { opacity: 1; transform: scale(1); }
  92%, 100% { opacity: 0; transform: scale(0.25); }
}
@keyframes ftDoneIn {
  0%, 16% { opacity: 0; transform: translateX(8px); }
  21%, 84% { opacity: 1; transform: translateX(0); }
  92%, 100% { opacity: 0; transform: translateX(6px); }
}
`;

  const body = `
  ${renderCardFrame(W, H, theme, 16)}
  <g class="ftCmd">
    <rect x="38" y="42" width="12" height="12" rx="2.5" fill="${theme.squares[4]}"/>
    <text x="60" y="53" font-size="16" font-weight="700" fill="${theme.text}">${cmdText}</text>
  </g>
  ${barEls.join('\n')}
  <g class="ftDone">
    <rect x="930" y="42" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
    <text x="952" y="53" font-size="16" font-weight="700" fill="${theme.squares[4]}">${doneText}</text>
  </g>
`;

  const svg = await buildSvgDocument({
    width: W,
    height: H,
    label: 'git push origin main - Everything up-to-date',
    usedText,
    css,
    body,
  });
  assertValidSvg(svg, `footer-${mode}.svg`);
  return svg;
}
