import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'profile', 'config.json');
const DATA_DIR = path.join(ROOT, 'profile', 'data');
const OUT_PATH = path.join(DATA_DIR, 'github.json');

const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

const USER_QUERY = `
query ProfileData($login: String!, $after: String) {
  user(login: $login) {
    login
    followers {
      totalCount
    }
    pullRequests(states: [OPEN, CLOSED, MERGED]) {
      totalCount
    }
    issues(states: [OPEN, CLOSED]) {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
            weekday
          }
        }
      }
    }
    repositories(
      ownerAffiliations: OWNER
      isFork: false
      privacy: PUBLIC
      first: 100
      after: $after
      orderBy: { field: STARGAZERS, direction: DESC }
    ) {
      totalCount
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function graphqlRequest(token, query, variables) {
  const res = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'gauravssharma-profile-cards',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(`GitHub GraphQL error: ${json.errors.map((e) => e.message).join('; ')}`);
  }
  return json.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('No GITHUB_TOKEN set; skipping GitHub data fetch.');
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const login = config.username;

  let after = null;
  let userSnapshot = null;
  const allRepos = [];

  do {
    const data = await graphqlRequest(token, USER_QUERY, { login, after });
    const user = data?.user;
    if (!user) {
      throw new Error(`GitHub user "${login}" not found.`);
    }
    if (!userSnapshot) {
      userSnapshot = user;
    }
    const nodes = user.repositories?.nodes ?? [];
    allRepos.push(...nodes);

    const pageInfo = user.repositories?.pageInfo;
    after = pageInfo?.hasNextPage ? pageInfo.endCursor : null;
  } while (after);

  let totalStars = 0;
  const langTotals = new Map();

  for (const repo of allRepos) {
    totalStars += repo.stargazerCount ?? 0;
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node?.name;
      const size = edge.size ?? 0;
      if (!name || size <= 0) continue;
      const prev = langTotals.get(name) ?? { name, bytes: 0, color: edge.node?.color ?? null };
      prev.bytes += size;
      if (!prev.color && edge.node?.color) prev.color = edge.node.color;
      langTotals.set(name, prev);
    }
  }

  const totalBytes = Array.from(langTotals.values()).reduce((sum, l) => sum + l.bytes, 0);
  const languages = Array.from(langTotals.values())
    .sort((a, b) => b.bytes - a.bytes)
    .map((l) => ({
      name: l.name,
      bytes: l.bytes,
      percent: totalBytes > 0 ? (l.bytes / totalBytes) * 100 : 0,
      color: l.color,
    }));

  const cc = userSnapshot.contributionsCollection;
  const commits = (cc.totalCommitContributions ?? 0) + (cc.restrictedContributionsCount ?? 0);

  const output = {
    username: userSnapshot.login,
    fetchedAt: new Date().toISOString(),
    stats: {
      commits,
      prs: userSnapshot.pullRequests?.totalCount ?? 0,
      issues: userSnapshot.issues?.totalCount ?? 0,
      stars: totalStars,
      repos: userSnapshot.repositories?.totalCount ?? allRepos.length,
      followers: userSnapshot.followers?.totalCount ?? 0,
    },
    languages,
    calendar: cc.contributionCalendar,
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data for ${output.username} to ${path.relative(ROOT, OUT_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
