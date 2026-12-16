import fs from 'node:fs/promises';
import path from 'node:path';

function createDeterministicRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function buildSampleCalendar() {
  const rng = createDeterministicRng(20261216);
  const end = new Date('2026-12-16T00:00:00Z');
  // Find Sunday 52 weeks back so we have 53 weeks ending on end's week
  const endDay = end.getUTCDay();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (52 * 7 + endDay));

  const weeks = [];
  let totalContributions = 0;
  const cursor = new Date(start);

  for (let w = 0; w < 53; w++) {
    const contributionDays = [];
    for (let d = 0; d < 7; d++) {
      if (cursor > end) break;
      const iso = cursor.toISOString().slice(0, 10);
      // Plant a visible 18-day sample streak around weeks 30-32 and an active 6-day tail
      const inLongestWindow = (w === 30 && d >= 2) || w === 31 || (w === 32 && d <= 5);
      const inCurrentWindow = (w === 52 && d >= Math.max(0, endDay - 5)) || (w === 51 && endDay < 5 && d >= 7 - (5 - endDay));
      let count = 0;
      if (inLongestWindow || inCurrentWindow) {
        count = 2 + Math.floor(rng() * 7);
      } else {
        const roll = rng();
        if (roll > 0.78) count = 5 + Math.floor(rng() * 6);
        else if (roll > 0.56) count = 2 + Math.floor(rng() * 3);
        else if (roll > 0.40) count = 1;
      }
      const level =
        count === 0
          ? 'NONE'
          : count === 1
            ? 'FIRST_QUARTILE'
            : count <= 3
              ? 'SECOND_QUARTILE'
              : count <= 6
                ? 'THIRD_QUARTILE'
                : 'FOURTH_QUARTILE';
      totalContributions += count;
      contributionDays.push({
        date: iso,
        contributionCount: count,
        contributionLevel: level,
        weekday: d,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    if (contributionDays.length > 0) {
      weeks.push({ contributionDays });
    }
  }

  return { totalContributions, weeks };
}

function getSampleData(username) {
  return {
    username,
    isSample: true,
    stats: {
      commits: 412,
      prs: 34,
      issues: 19,
      stars: 28,
      repos: 24,
      followers: 18,
    },
    languages: [
      { name: 'TypeScript', bytes: 440000, percent: 44.0 },
      { name: 'JavaScript', bytes: 270000, percent: 27.0 },
      { name: 'Python', bytes: 140000, percent: 14.0 },
      { name: 'HTML', bytes: 80000, percent: 8.0 },
      { name: 'CSS', bytes: 45000, percent: 4.5 },
      { name: 'Shell', bytes: 25000, percent: 2.5 },
    ],
    calendar: buildSampleCalendar(),
  };
}

export async function loadProfileData(rootDir, username) {
  const dataPath = path.join(rootDir, 'profile', 'data', 'github.json');
  try {
    const raw = await fs.readFile(dataPath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...parsed,
      isSample: false,
    };
  } catch {
    return getSampleData(username);
  }
}

export function computeStreaks(calendar) {
  const days = [];
  for (const week of calendar?.weeks ?? []) {
    for (const day of week.contributionDays ?? []) {
      days.push(day);
    }
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  let longest = { length: 0, startDate: null, endDate: null, dates: new Set() };
  let run = { length: 0, startDate: null, endDate: null, dates: [] };

  for (const day of days) {
    if ((day.contributionCount ?? 0) > 0) {
      if (run.length === 0) run.startDate = day.date;
      run.endDate = day.date;
      run.length += 1;
      run.dates.push(day.date);
      if (run.length >= longest.length) {
        longest = {
          length: run.length,
          startDate: run.startDate,
          endDate: run.endDate,
          dates: new Set(run.dates),
        };
      }
    } else {
      run = { length: 0, startDate: null, endDate: null, dates: [] };
    }
  }

  // Current streak: walk backwards from the last day (allow today to have 0 if yesterday was active)
  let current = { length: 0, startDate: null, endDate: null };
  if (days.length > 0) {
    let idx = days.length - 1;
    if ((days[idx].contributionCount ?? 0) === 0 && idx > 0 && (days[idx - 1].contributionCount ?? 0) > 0) {
      idx -= 1;
    }
    while (idx >= 0 && (days[idx].contributionCount ?? 0) > 0) {
      if (!current.endDate) current.endDate = days[idx].date;
      current.startDate = days[idx].date;
      current.length += 1;
      idx -= 1;
    }
  }

  return {
    totalContributions: calendar?.totalContributions ?? days.reduce((s, d) => s + (d.contributionCount ?? 0), 0),
    firstDate: days[0]?.date ?? null,
    lastDate: days[days.length - 1]?.date ?? null,
    longest,
    current,
  };
}

export function allocateLanguageSquares(languages) {
  const valid = (languages ?? []).filter((l) => l.percent > 0 || l.bytes > 0);
  if (valid.length === 0) {
    return [{ name: 'No data', percent: 100, squares: 100 }];
  }

  const totalPct = valid.reduce((s, l) => s + (l.percent ?? 0), 0) || 100;
  const normalized = valid.map((l) => ({
    name: l.name,
    percent: ((l.percent ?? 0) / totalPct) * 100,
  }));

  const top = normalized.slice(0, 4);
  const restPct = normalized.slice(4).reduce((s, l) => s + l.percent, 0);
  const buckets = restPct > 0.05 ? [...top, { name: 'Other', percent: restPct }] : top;

  // Largest remainder method summing to exactly 100
  const raw = buckets.map((b) => (b.percent / 100) * 100);
  const floors = raw.map((v) => Math.floor(v));
  let remainder = 100 - floors.reduce((a, b) => a + b, 0);

  const order = raw
    .map((v, i) => ({ i, frac: v - floors[i] }))
    .sort((a, b) => b.frac - a.frac);

  for (let k = 0; k < remainder; k++) {
    floors[order[k % order.length].i] += 1;
  }

  return buckets.map((b, i) => ({
    name: b.name,
    percent: b.percent,
    squares: floors[i],
  }));
}
