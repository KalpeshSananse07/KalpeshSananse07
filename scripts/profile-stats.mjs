import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const query = `query($login: String!, $cursor: String) {
  user(login: $login) {
    followers { totalCount }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
    repositories(first: 100, after: $cursor, privacy: PUBLIC,
      ownerAffiliations: OWNER, isFork: false) {
      pageInfo { hasNextPage endCursor }
      nodes {
        stargazerCount
        languages(first: 100) {
          totalCount
          edges { size node { name } }
        }
      }
    }
  }
}`;

export function streaks(days, today) {
  const completedDays = days.filter(day => day.date <= today);
  let longest = 0;
  let run = 0;
  for (const day of completedDays) {
    run = day.contributionCount > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  // An unfinished UTC day does not break yesterday's streak.
  if (completedDays.at(-1)?.date === today && completedDays.at(-1).contributionCount === 0) {
    completedDays.pop();
  }
  let current = 0;
  for (const day of completedDays.toReversed()) {
    if (day.contributionCount === 0) break;
    current++;
  }
  return { current, longest };
}

const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
})[char]);

export function card(title, rows, updated) {
  const height = 100 + rows.length * 30;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="${height}" viewBox="0 0 520 ${height}" role="img" aria-labelledby="title">
  <title id="title">${escape(title)}</title>
  <rect x="1" y="1" width="518" height="${height - 2}" rx="10" fill="#0d1117" stroke="#30363d"/>
  <g font-family="Segoe UI,Arial,sans-serif" fill="#c9d1d9">
    <text x="24" y="36" font-size="20" fill="#58a6ff">${escape(title)}</text>
    ${rows.map(([label, value], i) => `<text x="24" y="${72 + i * 30}" font-size="15">${escape(label)}</text><text x="494" y="${72 + i * 30}" text-anchor="end" font-size="15">${escape(value)}</text>`).join('\n    ')}
    <text x="24" y="${height - 16}" font-size="11" fill="#8b949e">Updated ${escape(updated)} UTC</text>
  </g>
</svg>
`;
}

function main() {
  const login = process.env.PROFILE_USER;
  if (!login) throw new Error('PROFILE_USER must be set.');
  const repos = [];
  let cursor;
  let user;
  do {
    const args = ['api', 'graphql', '-f', `query=${query}`, '-f', `login=${login}`];
    if (cursor) args.push('-f', `cursor=${cursor}`);
    const result = JSON.parse(execFileSync('gh', args, { encoding: 'utf8' }));
    if (result.errors?.length) throw new Error(JSON.stringify(result.errors));
    user = result.data.user;
    if (!user) throw new Error(`GitHub user not found: ${login}`);
    repos.push(...user.repositories.nodes);
    cursor = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
  } while (cursor);

  const languages = new Map();
  for (const repo of repos) {
    if (repo.languages.totalCount > repo.languages.edges.length) {
      throw new Error('Repository language results were truncated.');
    }
    for (const { size, node } of repo.languages.edges) {
      languages.set(node.name, (languages.get(node.name) ?? 0) + size);
    }
  }
  const totalBytes = [...languages.values()].reduce((sum, size) => sum + size, 0);
  const languageRows = [...languages.entries()]
    .sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([name, size]) => [name, `${(size / totalBytes * 100).toFixed(1)}%`]);
  const calendar = user.contributionsCollection.contributionCalendar;
  const updated = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const streak = streaks(calendar.weeks.flatMap(week => week.contributionDays), updated.slice(0, 10));
  const rows = [
    ['Public repositories (excluding forks)', repos.length],
    ['Stars earned (public, non-fork repos)', repos.reduce((sum, repo) => sum + repo.stargazerCount, 0)],
    ['Followers', user.followers.totalCount],
    ['Contributions (past year)', calendar.totalContributions],
    ['Current streak (within past year)', `${streak.current} days`],
    ['Longest streak (within past year)', `${streak.longest} days`],
  ];
  mkdirSync('assets', { recursive: true });
  writeFileSync('assets/stats.svg', card(`${login} - GitHub Stats`, rows, updated));
  writeFileSync('assets/languages.svg', card('Top Languages - Public Non-Fork Repos',
    languageRows.length ? languageRows : [['No language data yet', '-']], updated));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
