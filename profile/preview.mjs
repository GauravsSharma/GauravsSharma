import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'profile', 'config.json');
const CARDS_DIR = path.join(ROOT, 'profile', 'cards');
const PORT = Number(process.env.PORT ?? 4173);

function renderPreviewHtml(config) {
  const projects = config.projects ?? [];
  const links = config.links ?? [];

  const renderColumn = (mode) => {
    const isDark = mode === 'dark';
    const cardUrl = (name) => `/cards/${name}-${mode}.svg`;

    const projectPairs = [];
    for (let i = 0; i < projects.length; i += 2) {
      const pairHtml = projects
        .slice(i, i + 2)
        .map((proj, off) => {
          const idx = i + off + 1;
          const img = `<img src="${cardUrl(`project-${idx}`)}" alt="${proj.name}" style="width:49%;height:auto;" />`;
          return /^https?:\/\//i.test(proj.link ?? '')
            ? `<a href="${proj.link}" target="_blank" rel="noreferrer" style="display:inline-block;width:49%;vertical-align:top;"><img src="${cardUrl(`project-${idx}`)}" alt="${proj.name}" style="width:100%;height:auto;display:block;" /></a>`
            : `<span style="display:inline-block;width:49%;vertical-align:top;">${img.replace('width:49%', 'width:100%')}</span>`;
        })
        .join('\n');
      projectPairs.push(`<div class="row pair">${pairHtml}</div>`);
    }

    const linkRow = links
      .map((lnk) => {
        const slug = String(lnk.icon ?? lnk.label)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-');
        return `<a href="${lnk.url}" target="_blank" rel="noreferrer" style="display:inline-block;width:23%;"><img src="${cardUrl(`link-${slug}`)}" alt="${lnk.label}" style="width:100%;height:auto;display:block;" /></a>`;
      })
      .join('\n');

    return `
      <section class="pane ${isDark ? 'pane-dark' : 'pane-light'}">
        <div class="pane-label">${isDark ? 'Dark mode (prefers-color-scheme: dark)' : 'Light mode (prefers-color-scheme: light)'}</div>
        <div class="gh-readme">
          <div class="row"><img src="${cardUrl('header')}" alt="Header" style="width:100%;" /></div>
          <div class="row"><img src="${cardUrl('about')}" alt="About" style="width:100%;" /></div>
          <div class="row"><img src="${cardUrl('stack')}" alt="Stack" style="width:100%;" /></div>
          <div class="row pair">
            <img src="${cardUrl('stats')}" alt="Stats" style="width:49%;" />
            <img src="${cardUrl('languages')}" alt="Languages" style="width:49%;" />
          </div>
          <div class="row"><img src="${cardUrl('streak')}" alt="Streak" style="width:100%;" /></div>
          <div class="row"><img src="${cardUrl('projects-heading')}" alt="Projects" style="width:100%;" /></div>
          ${projectPairs.join('\n')}
          <div class="row links">${linkRow}</div>
          <div class="row"><img src="${cardUrl('footer')}" alt="Footer" style="width:100%;" /></div>
        </div>
      </section>
    `;
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${config.username} — Profile Cards Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #161b22;
      color: #f0f6fc;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 24px;
      background: #0d1117;
      border-bottom: 1px solid #30363d;
    }
    header h1 {
      font-size: 14px;
      margin: 0;
      font-weight: 600;
    }
    .controls {
      display: flex;
      gap: 8px;
    }
    button {
      background: #21262d;
      color: #c9d1d9;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 12px;
      cursor: pointer;
    }
    button.active {
      background: #e1141a;
      border-color: #e1141a;
      color: #ffffff;
      font-weight: 600;
    }
    main {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 24px;
      padding: 24px;
    }
    .pane {
      width: 944px;
      max-width: 100%;
      border-radius: 12px;
      padding: 20px 24px 28px;
      border: 1px solid #30363d;
    }
    .pane-light { background: #ffffff; color: #1f2328; }
    .pane-dark { background: #0d1117; color: #e6edf3; }
    .pane-label {
      font-size: 12px;
      font-weight: 600;
      opacity: 0.7;
      margin-bottom: 14px;
    }
    .gh-readme {
      width: 100%;
      max-width: 896px;
      margin: 0 auto;
    }
    .row {
      margin-bottom: 12px;
      text-align: center;
    }
    .row.pair, .row.links {
      display: flex;
      justify-content: center;
      gap: 1.5%;
      align-items: flex-start;
    }
    .row img {
      height: auto;
      display: block;
    }
    body.mode-light .pane-dark { display: none; }
    body.mode-dark .pane-light { display: none; }
  </style>
</head>
<body class="mode-both">
  <header>
    <h1>GitHub Profile README Preview (${config.username} @ 896px GitHub width)</h1>
    <div class="controls">
      <button onclick="setMode('both')" id="btn-both" class="active">Side by Side</button>
      <button onclick="setMode('light')" id="btn-light">Light</button>
      <button onclick="setMode('dark')" id="btn-dark">Dark</button>
    </div>
  </header>
  <main>
    ${renderColumn('light')}
    ${renderColumn('dark')}
  </main>
  <script>
    function setMode(mode) {
      document.body.className = 'mode-' + mode;
      for (const id of ['both', 'light', 'dark']) {
        document.getElementById('btn-' + id).classList.toggle('active', id === mode);
      }
    }
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url ?? '/').split('?')[0];
    if (urlPath === '/' || urlPath === '/index.html') {
      const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
      const html = renderPreviewHtml(config);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (urlPath.startsWith('/cards/')) {
      const safeName = path.basename(urlPath);
      const filePath = path.join(CARDS_DIR, safeName);
      const svg = await fs.readFile(filePath, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(svg);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(String(err));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}`);
});
