import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractAvatarGrid } from './lib/avatar.mjs';
import {
  renderAboutCard,
  renderFooterCard,
  renderHeaderCard,
  renderLanguagesCard,
  renderLinkCard,
  renderProjectCard,
  renderProjectsHeadingCard,
  renderStackCard,
  renderStatsCard,
  renderStreakCard,
} from './lib/cards.mjs';
import { loadProfileData } from './lib/data.mjs';
import { escapeXml } from './lib/svg.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'profile', 'config.json');
const CARDS_DIR = path.join(ROOT, 'profile', 'cards');
const README_PATH = path.join(ROOT, 'README.md');

function pictureBlock({ baseName, alt, width }) {
  return [
    '<picture>',
    `  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${baseName}-dark.svg" />`,
    `  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${baseName}-light.svg" />`,
    `  <img alt="${escapeXml(alt)}" src="profile/cards/${baseName}-light.svg" width="${width}" />`,
    '</picture>',
  ].join('\n');
}

function linkWrappedPicture({ href, baseName, alt, width }) {
  const pic = pictureBlock({ baseName, alt, width });
  if (!href || !/^(https?:\/\/|mailto:)/i.test(href)) {
    return pic;
  }
  return `<a href="${escapeXml(href)}">\n${pic}\n</a>`;
}

function buildReadme(config) {
  const projects = config.projects ?? [];
  const links = config.links ?? [];

  const sections = [];

  // 1. Header
  sections.push(
    `<p align="center">\n${pictureBlock({
      baseName: 'header',
      alt: `${config.headerName} - ${config.role} (${config.location})`,
      width: '100%',
    })}\n</p>`,
  );

  // 2. About
  sections.push(
    `<p align="center">\n${pictureBlock({
      baseName: 'about',
      alt: `About ${config.headerName} commit timeline`,
      width: '100%',
    })}\n</p>`,
  );

  // 3. Stack
  sections.push(
    `<p align="center">\n${pictureBlock({
      baseName: 'stack',
      alt: `Tech stack: ${(config.stack ?? []).join(', ')}`,
      width: '100%',
    })}\n</p>`,
  );

  // 4 & 5. Stats + Languages pair (49% each)
  sections.push(
    `<p align="center">\n${pictureBlock({
      baseName: 'stats',
      alt: `GitHub statistics for ${config.username}`,
      width: '49%',
    })}\n${pictureBlock({
      baseName: 'languages',
      alt: `Top programming languages for ${config.username}`,
      width: '49%',
    })}\n</p>`,
  );

  // 6. Streak
  sections.push(
    `<p align="center">\n${pictureBlock({
      baseName: 'streak',
      alt: `Contribution graph and streaks for ${config.username}`,
      width: '100%',
    })}\n</p>`,
  );

  // 7. Projects heading + pairs (49% each)
  sections.push(
    `<p align="center">\n${pictureBlock({
      baseName: 'projects-heading',
      alt: 'Featured projects',
      width: '100%',
    })}\n</p>`,
  );

  for (let i = 0; i < projects.length; i += 2) {
    const pair = projects.slice(i, i + 2).map((proj, offset) => {
      const idx = i + offset + 1;
      return linkWrappedPicture({
        href: proj.link,
        baseName: `project-${idx}`,
        alt: `${proj.name}: ${proj.description}`,
        width: '49%',
      });
    });
    sections.push(`<p align="center">\n${pair.join('\n')}\n</p>`);
  }

  // 8. Links (23% each)
  if (links.length > 0) {
    const linkItems = links.map((lnk) => {
      const slug = String(lnk.icon ?? lnk.label)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      return linkWrappedPicture({
        href: lnk.url,
        baseName: `link-${slug}`,
        alt: `${lnk.label}: ${lnk.handle}`,
        width: '23%',
      });
    });
    sections.push(`<p align="center">\n${linkItems.join('\n')}\n</p>`);
  }

  // 9. Footer
  sections.push(
    `<p align="center">\n${pictureBlock({
      baseName: 'footer',
      alt: 'git push origin main - Everything up-to-date',
      width: '100%',
    })}\n</p>`,
  );

  return `${sections.join('\n\n')}\n`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const data = await loadProfileData(ROOT, config.username);
  const avatar = await extractAvatarGrid(ROOT, config.avatar);

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const expectedFiles = new Set();

  for (const mode of ['light', 'dark']) {
    const theme = config.theme[mode];
    const jobs = [
      ['header', renderHeaderCard({ config, avatar, mode, theme })],
      ['about', renderAboutCard({ config, mode, theme })],
      ['stack', renderStackCard({ config, mode, theme })],
      ['stats', renderStatsCard({ config, data, mode, theme })],
      ['languages', renderLanguagesCard({ data, mode, theme })],
      ['streak', renderStreakCard({ data, mode, theme })],
      ['projects-heading', renderProjectsHeadingCard({ config, mode, theme })],
      ['footer', renderFooterCard({ mode, theme })],
    ];

    (config.projects ?? []).forEach((project, index) => {
      jobs.push([`project-${index + 1}`, renderProjectCard({ project, index, mode, theme })]);
    });

    (config.links ?? []).forEach((link, index) => {
      const slug = String(link.icon ?? link.label)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      jobs.push([`link-${slug}`, renderLinkCard({ link, index, mode, theme })]);
    });

    const rendered = await Promise.all(
      jobs.map(async ([name, promise]) => [name, await promise]),
    );

    for (const [name, svg] of rendered) {
      const filename = `${name}-${mode}.svg`;
      expectedFiles.add(filename);
      await fs.writeFile(path.join(CARDS_DIR, filename), svg, 'utf8');
    }
  }

  // Remove stale SVGs if config projects/links changed
  const existing = await fs.readdir(CARDS_DIR);
  for (const file of existing) {
    if (file.endsWith('.svg') && !expectedFiles.has(file)) {
      await fs.unlink(path.join(CARDS_DIR, file));
    }
  }

  const readme = buildReadme(config);
  await fs.writeFile(README_PATH, readme, 'utf8');

  console.log(
    `Rendered ${expectedFiles.size} SVG cards to profile/cards/ (${data.isSample ? 'sample data' : 'fetched GitHub data'}) and updated README.md.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
