import * as simpleIcons from 'simple-icons';

const SIMPLE_ICON_SLUGS = {
  react: 'siReact',
  'next.js': 'siNextdotjs',
  nextjs: 'siNextdotjs',
  'node.js': 'siNodedotjs',
  nodejs: 'siNodedotjs',
  'express.js': 'siExpress',
  expressjs: 'siExpress',
  express: 'siExpress',
  typescript: 'siTypescript',
  javascript: 'siJavascript',
  mongodb: 'siMongodb',
  postgresql: 'siPostgresql',
  prisma: 'siPrisma',
  redis: 'siRedis',
  kafka: 'siApachekafka',
  'socket.io': 'siSocketdotio',
  socketio: 'siSocketdotio',
  docker: 'siDocker',
  nginx: 'siNginx',
  'gemini api': 'siGooglegemini',
  gemini: 'siGooglegemini',
  instagram: 'siInstagram',
  github: 'siGithub',
  email: 'siGmail',
  gmail: 'siGmail',
};

const LINE_ICONS = {
  aws: `
    <path d="M7.2 14.5h9.8a3.2 3.2 0 0 0 .4-6.37A4.8 4.8 0 0 0 8 7.5a3.7 3.7 0 0 0-.8 7Z" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M5.5 17.8c3.6 2.2 8.4 2.2 12.2.2" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round"/>
    <path d="m16.2 16.5 2.1.9-.6 2.2" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  linkedin: `
    <rect x="3" y="3" width="18" height="18" rx="3.5" fill="none" stroke="COLOR" stroke-width="1.8"/>
    <path d="M8 10.5v6" fill="none" stroke="COLOR" stroke-width="1.9" stroke-linecap="round"/>
    <circle cx="8" cy="7.6" r="1" fill="COLOR"/>
    <path d="M12 16.5v-6m0 1.8a2.4 2.4 0 0 1 4.5 1.1v3.1" fill="none" stroke="COLOR" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  fallback: `
    <rect x="4" y="4" width="7" height="7" rx="1.5" fill="none" stroke="COLOR" stroke-width="1.8"/>
    <rect x="13" y="4" width="7" height="7" rx="1.5" fill="none" stroke="COLOR" stroke-width="1.8"/>
    <rect x="4" y="13" width="7" height="7" rx="1.5" fill="none" stroke="COLOR" stroke-width="1.8"/>
    <rect x="13" y="13" width="7" height="7" rx="1.5" fill="none" stroke="COLOR" stroke-width="1.8"/>
  `,
};

/**
 * Returns inner SVG markup scaled into a 24x24 viewBox for a tech/link name.
 */
export function renderIcon24(name, color) {
  const key = String(name).trim().toLowerCase();
  const exportName = SIMPLE_ICON_SLUGS[key];
  if (exportName && simpleIcons[exportName]) {
    const icon = simpleIcons[exportName];
    return `<path d="${icon.path}" fill="${color}"/>`;
  }
  const lineTemplate = LINE_ICONS[key] ?? LINE_ICONS.fallback;
  return lineTemplate.replaceAll('COLOR', color);
}
