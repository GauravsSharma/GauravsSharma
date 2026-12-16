import path from 'node:path';
import sharp from 'sharp';

/**
 * Generates a 40x40 (or gridSize x gridSize) grid of shade levels 0..7
 * where 0 = background (empty square) and 1..7 = darkest-to-brightest subject tones.
 */
export async function extractAvatarGrid(rootDir, avatarConfig) {
  const imgPath = path.resolve(rootDir, avatarConfig.path);
  const size = avatarConfig.gridSize ?? 40;
  const crop = avatarConfig.crop ?? { left: 0.27, top: 0.18, width: 0.46, height: 0.48 };

  const meta = await sharp(imgPath).metadata();
  const extractRegion = {
    left: Math.max(0, Math.round(meta.width * crop.left)),
    top: Math.max(0, Math.round(meta.height * crop.top)),
    width: Math.min(meta.width, Math.round(meta.width * crop.width)),
    height: Math.min(meta.height, Math.round(meta.height * crop.height)),
  };

  const { data } = await sharp(imgPath)
    .extract(extractRegion)
    .resize(size, size, { fit: 'cover' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const fg = Array.from({ length: size }, () => Array(size).fill(false));
  const lums = Array.from({ length: size }, () => Array(size).fill(0));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 3;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      lums[y][x] = lum;

      const nx = (x - (size - 1) / 2) / (size * 0.34);
      const ny = (y - (size * 0.51)) / (size * 0.39);
      const dist = Math.sqrt(nx * nx + ny * ny);

      const isGreenish = g > r * 0.96 && g - b > 6;
      const isWarmSkin = r > g + 8 && r > b + 15;
      const isNeckOrHoodie = y >= Math.round(size * 0.77) && x >= Math.round(size * 0.12) && x <= Math.round(size * 0.88) && !isGreenish;
      const inHead = dist <= 0.92 && !isGreenish && !(dist > 0.72 && lum > 140 && !isWarmSkin);
      const leftEdgeArtifact = x < Math.round(size * 0.22) && y < Math.round(size * 0.77);
      const rightEdgeArtifact = x > Math.round(size * 0.82) && y < Math.round(size * 0.77);

      if ((inHead || isNeckOrHoodie || (isWarmSkin && dist < 1.05)) && !leftEdgeArtifact && !rightEdgeArtifact) {
        fg[y][x] = true;
      }
    }
  }

  // Morphological cleanup: fill 1-pixel holes, drop isolated 1-pixel specks
  const clean = fg.map((row) => [...row]);
  for (let pass = 0; pass < 2; pass++) {
    const src = clean.map((row) => [...row]);
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const neighbors =
          (src[y - 1][x] ? 1 : 0) +
          (src[y + 1][x] ? 1 : 0) +
          (src[y][x - 1] ? 1 : 0) +
          (src[y][x + 1] ? 1 : 0);
        if (!src[y][x] && neighbors >= 3) clean[y][x] = true;
        if (src[y][x] && neighbors <= 1) clean[y][x] = false;
      }
    }
  }

  const fgLums = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (clean[y][x]) fgLums.push(lums[y][x]);
    }
  }

  const minL = fgLums.length ? Math.min(...fgLums) : 0;
  const maxL = fgLums.length ? Math.max(...fgLums) : 255;
  const span = maxL - minL || 1;

  // Grid of 0 (background) or 1..7 (1 = darkest hair/eyes/hoodie, 7 = brightest skin)
  const grid = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => {
      if (!clean[y][x]) return 0;
      const norm = (lums[y][x] - minL) / span;
      return Math.min(7, Math.max(1, Math.round(norm * 6) + 1));
    }),
  );

  return { size, grid };
}

/**
 * Returns 8 colors: [emptyBg, shade1(darkest) ... shade7(brightest)]
 * Flipped relative to the light/dark ramp order so positive face contrast is preserved in both themes.
 */
export function getAvatarPalette(mode, themePalette) {
  const empty = themePalette.squares[0];
  if (mode === 'light') {
    // Light card: dark hair/eyes -> darkest crimson (#540508..#9A0B10), bright skin -> softest coral (#FADAD4)
    return [
      empty,
      '#4F0508', // 1 darkest (hair, eyes, hoodie)
      '#78080D', // 2
      '#9A0B10', // 3
      '#C41016', // 4
      '#E1141A', // 5
      '#F08A80', // 6
      '#F8CFC8', // 7 brightest (skin highlights)
    ];
  }
  // Dark card: flipped shades relative to dark empty->full so dark features stay dark and bright skin glows bright
  return [
    empty,
    '#3B090C', // 1 darkest (hair, eyes, hoodie)
    '#5A0D12', // 2
    '#7D1016', // 3
    '#A31219', // 4
    '#D4141A', // 5
    '#FF5A5E', // 6
    '#FF9A9D', // 7 brightest (skin highlights)
  ];
}
