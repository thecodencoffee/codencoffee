import {
  GitHubNewsItem,
  GitHubPublicEvent,
  GitHubPublicRepo,
  GitHubUserProfile,
  NewsCategory,
  ProjectCategory,
  ProjectItem,
} from '../types';

export const DEFAULT_GITHUB_USERNAME = 'thecodencoffee';
export const FALLBACK_GITHUB_USERNAME = 'msxfury';

const GITHUB_CACHE_KEY = 'codencoffee_github_public_cache_v2';

export interface GitHubPublicDataResult {
  profile: GitHubUserProfile | null;
  repos: GitHubPublicRepo[];
  events: GitHubPublicEvent[];
  totalStars: number;
  error: string | null;
}

interface StoredGitHubCache extends GitHubPublicDataResult {
  fetchedAt?: number;
}

function readRawCachedGitHub(): StoredGitHubCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GITHUB_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredGitHubCache>;
    const repos = (Array.isArray(parsed.repos) ? parsed.repos : []).filter(
      (repo) => repo && repo.private === false && repo.visibility !== 'private'
    );
    const events = (Array.isArray(parsed.events) ? parsed.events : []).filter(
      (ev) => ev && ev.public !== false
    );
    if (!parsed.profile && repos.length === 0) return null;
    const totalStars =
      typeof parsed.totalStars === 'number'
        ? parsed.totalStars
        : repos.reduce((acc, r) => acc + (r.stargazers_count || 0), 0);
    return {
      profile: parsed.profile || null,
      repos,
      events,
      totalStars,
      error: null,
      fetchedAt: typeof parsed.fetchedAt === 'number' ? parsed.fetchedAt : 0,
    };
  } catch {
    return null;
  }
}

export function readCachedGitHubData(): GitHubPublicDataResult | null {
  const cached = readRawCachedGitHub();
  if (!cached) return null;
  return {
    profile: cached.profile,
    repos: cached.repos,
    events: cached.events,
    totalStars: cached.totalStars,
    error: null,
  };
}

export function writeCachedGitHubData(data: GitHubPublicDataResult): void {
  if (typeof window === 'undefined') return;
  try {
    const publicOnlyRepos = (Array.isArray(data.repos) ? data.repos : []).filter(
      (repo) => repo && repo.private === false && repo.visibility !== 'private'
    );
    const publicOnlyEvents = (Array.isArray(data.events) ? data.events : []).filter(
      (ev) => ev && ev.public !== false
    );
    if (!data.profile && publicOnlyRepos.length === 0) return;
    window.localStorage.setItem(
      GITHUB_CACHE_KEY,
      JSON.stringify({
        profile: data.profile,
        repos: publicOnlyRepos,
        events: publicOnlyEvents,
        totalStars: data.totalStars,
        fetchedAt: Date.now(),
      })
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Fetches public profile and strictly PUBLIC-ONLY repositories from GitHub API.
 */
let proxyUnavailable = false;

export async function fetchGitHubPublicData(): Promise<GitHubPublicDataResult> {
  const cached = readRawCachedGitHub();
  const envToken =
    (typeof import.meta !== 'undefined' &&
      import.meta.env &&
      (import.meta.env.VITE_GITHUB_TOKEN as string | undefined)) ||
    '';
  const cleanToken = envToken.trim();

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };

  if (cleanToken) {
    headers.Authorization = `Bearer ${cleanToken}`;
  }

  try {
    // 1. Check server-side /api/github route first (uses private GITHUB_TOKEN Secret on Vercel)
    if (!proxyUnavailable) {
      try {
        const proxyRes = await fetch('/api/github', { cache: 'no-store' });
        const contentType = proxyRes.headers.get('content-type') || '';
        if (proxyRes.status === 404 || !contentType.includes('application/json')) {
          proxyUnavailable = true;
        } else if (proxyRes.ok) {
          const proxyJson = await proxyRes.json();
          if (proxyJson && (proxyJson.profile || Array.isArray(proxyJson.repos))) {
            const publicOnly = (Array.isArray(proxyJson.repos) ? proxyJson.repos : []).filter(
              (r: GitHubPublicRepo) => r.private === false && r.visibility !== 'private'
            );
            const publicEvents = (Array.isArray(proxyJson.events) ? proxyJson.events : []).filter(
              (ev: GitHubPublicEvent) => ev && ev.public !== false
            );
            const proxyResult: GitHubPublicDataResult = {
              profile: proxyJson.profile || null,
              repos: publicOnly,
              events: publicEvents,
              totalStars:
                typeof proxyJson.totalStars === 'number'
                  ? proxyJson.totalStars
                  : publicOnly.reduce(
                      (acc: number, r: GitHubPublicRepo) => acc + (r.stargazers_count || 0),
                      0
                    ),
              error: proxyJson.error || null,
            };
            writeCachedGitHubData(proxyResult);
            return proxyResult;
          }
        }
      } catch {
        proxyUnavailable = true;
        // Fall back to direct GitHub REST API below when running without serverless route
      }
    }

    let targetUsername = DEFAULT_GITHUB_USERNAME;
    let profileData: GitHubUserProfile | null = null;
    let rawRepos: GitHubPublicRepo[] = [];
    let rawEvents: GitHubPublicEvent[] = [];

    // If a real GitHub token is configured in Secrets, fetch the token owner's profile directly
    if (cleanToken) {
      const authUserRes = await fetch('https://api.github.com/user', {
        headers,
        cache: 'no-store',
      });
      if (authUserRes.ok) {
        profileData = (await authUserRes.json()) as GitHubUserProfile;
        targetUsername = profileData.login;
      }
    }

    if (profileData) {
      const [reposRes, eventsRes] = await Promise.all([
        fetch(
          `https://api.github.com/users/${encodeURIComponent(
            targetUsername
          )}/repos?type=public&sort=updated&per_page=100`,
          { headers, cache: 'no-store' }
        ),
        fetch(
          `https://api.github.com/users/${encodeURIComponent(
            targetUsername
          )}/events/public?per_page=100`,
          { headers, cache: 'no-store' }
        ),
      ]);
      if (reposRes.ok) {
        rawRepos = (await reposRes.json()) as GitHubPublicRepo[];
      }
      if (eventsRes.ok) {
        rawEvents = (await eventsRes.json()) as GitHubPublicEvent[];
      }
    } else {
      // Fetch profile, strictly PUBLIC repositories, and public events in parallel
      const [profileRes, reposRes, eventsRes] = await Promise.all([
        fetch(`https://api.github.com/users/${encodeURIComponent(targetUsername)}`, {
          headers,
          cache: 'no-store',
        }),
        fetch(
          `https://api.github.com/users/${encodeURIComponent(
            targetUsername
          )}/repos?type=public&sort=updated&per_page=100`,
          { headers, cache: 'no-store' }
        ),
        fetch(
          `https://api.github.com/users/${encodeURIComponent(
            targetUsername
          )}/events/public?per_page=100`,
          { headers, cache: 'no-store' }
        ),
      ]);

      if (profileRes.ok) {
        profileData = (await profileRes.json()) as GitHubUserProfile;
      }
      if (reposRes.ok) {
        rawRepos = (await reposRes.json()) as GitHubPublicRepo[];
      }
      if (eventsRes.ok) {
        rawEvents = (await eventsRes.json()) as GitHubPublicEvent[];
      }

      if (!profileData || (!cleanToken && rawRepos.length === 0 && targetUsername !== FALLBACK_GITHUB_USERNAME)) {
        const [fallbackProfileRes, fallbackReposRes, fallbackEventsRes] = await Promise.all([
          fetch(`https://api.github.com/users/${encodeURIComponent(FALLBACK_GITHUB_USERNAME)}`, {
            headers,
            cache: 'no-store',
          }),
          fetch(
            `https://api.github.com/users/${encodeURIComponent(
              FALLBACK_GITHUB_USERNAME
            )}/repos?type=public&sort=updated&per_page=100`,
            { headers, cache: 'no-store' }
          ),
          fetch(
            `https://api.github.com/users/${encodeURIComponent(
              FALLBACK_GITHUB_USERNAME
            )}/events/public?per_page=100`,
            { headers, cache: 'no-store' }
          ),
        ]);

        if (!profileData && fallbackProfileRes.ok) {
          profileData = (await fallbackProfileRes.json()) as GitHubUserProfile;
          targetUsername = FALLBACK_GITHUB_USERNAME;
        }
        if (rawRepos.length === 0 && fallbackReposRes.ok) {
          const fallbackRepos = (await fallbackReposRes.json()) as GitHubPublicRepo[];
          if (Array.isArray(fallbackRepos) && fallbackRepos.length > 0) {
            rawRepos = fallbackRepos;
            if (fallbackProfileRes.ok && !profileData) {
              profileData = (await fallbackProfileRes.json()) as GitHubUserProfile;
            }
          }
        } else if (!profileData) {
          throw new Error(`GitHub API responded with status ${profileRes.status}.`);
        }
        if (rawEvents.length === 0 && fallbackEventsRes.ok) {
          const fallbackEvents = (await fallbackEventsRes.json()) as GitHubPublicEvent[];
          if (Array.isArray(fallbackEvents)) {
            rawEvents = fallbackEvents;
          }
        }
      }
    }

    // STRICT PUBLIC-ONLY FILTER: Never allow any private repository through
    const publicOnlyRepos = (Array.isArray(rawRepos) ? rawRepos : []).filter(
      (repo) => repo.private === false && repo.visibility !== 'private'
    );
    const publicOnlyEvents = (Array.isArray(rawEvents) ? rawEvents : []).filter(
      (ev) => ev && ev.public !== false
    );

    const totalStars = publicOnlyRepos.reduce(
      (acc, repo) => acc + (repo.stargazers_count || 0),
      0
    );

    const result: GitHubPublicDataResult = {
      profile: profileData,
      repos: publicOnlyRepos,
      events: publicOnlyEvents,
      totalStars,
      error: null,
    };
    writeCachedGitHubData(result);
    return result;
  } catch (err) {
    if (cached) {
      return {
        profile: cached.profile,
        repos: cached.repos,
        events: cached.events,
        totalStars: cached.totalStars,
        error: null,
      };
    }
    return {
      profile: null,
      repos: [],
      events: [],
      totalStars: 0,
      error: err instanceof Error ? err.message : 'Unable to reach GitHub API.',
    };
  }
}

function formatNewsDate(iso: string): { year: number; displayDate: string; fullTime: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { year: new Date().getFullYear(), displayDate: iso.slice(0, 10), fullTime: iso };
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const fullTime = d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return { year: yyyy, displayDate: `${yyyy} ${mm}.${dd}`, fullTime };
}

function sameCalendarDay(isoA?: string, isoB?: string): boolean {
  if (!isoA || !isoB) return false;
  return isoA.slice(0, 10) === isoB.slice(0, 10);
}

/**
 * Combines live GitHub public activity events (pushes, repo creations, releases, PRs, issues)
 * with public repository creation & update dates so the News page stays automatically up to date
 * whenever any repo is created or changed, sorted strictly newest-first by date and year.
 */
export function buildGitHubNewsItems(
  events: GitHubPublicEvent[],
  repos: GitHubPublicRepo[]
): GitHubNewsItem[] {
  const repoMap = new Map<string, GitHubPublicRepo>();
  const publicRepos = repos.filter((r) => r.private === false && r.visibility !== 'private');
  publicRepos.forEach((r) => {
    repoMap.set(r.full_name.toLowerCase(), r);
  });

  const items: GitHubNewsItem[] = [];
  const coveredRepoDays = new Set<string>();

  for (const ev of events) {
    if (!ev || ev.public === false || !ev.repo?.name || !ev.created_at) continue;
    const repoFullName = ev.repo.name;
    const shortName = repoFullName.includes('/')
      ? repoFullName.split('/').slice(1).join('/')
      : repoFullName;
    const matchedRepo = repoMap.get(repoFullName.toLowerCase());
    const repoUrl = matchedRepo?.html_url || `https://github.com/${repoFullName}`;
    const { year, displayDate, fullTime } = formatNewsDate(ev.created_at);
    const dayKey = `${repoFullName.toLowerCase()}:${ev.created_at.slice(0, 10)}`;

    let category: NewsCategory = 'News';
    let title = '';
    const paragraphs: string[] = [];
    const metaLines: string[] = [`Repository: ${repoFullName}`, `Date: ${fullTime}`];
    let eventUrl: string | undefined = repoUrl;

    switch (ev.type) {
      case 'CreateEvent': {
        const refType = ev.payload?.ref_type || 'repository';
        const ref = ev.payload?.ref;
        if (refType === 'repository') {
          category = 'Created';
          title = `Created repository "${shortName}"`;
          paragraphs.push(
            matchedRepo?.description ||
              ev.payload?.description ||
              `A new public repository (${repoFullName}) was created and published on GitHub.`
          );
          if (matchedRepo?.language) metaLines.push(`Language: ${matchedRepo.language}`);
          coveredRepoDays.add(dayKey);
        } else {
          category = 'Created';
          title = `Created ${refType} "${ref || 'main'}" in ${shortName}`;
          paragraphs.push(
            `A new ${refType}${ref ? ` named "${ref}"` : ''} was added to ${repoFullName}.`
          );
          if (matchedRepo?.description) paragraphs.push(matchedRepo.description);
        }
        break;
      }
      case 'PushEvent': {
        const commits = Array.isArray(ev.payload?.commits) ? ev.payload!.commits! : [];
        const commitCount = ev.payload?.size || commits.length || 1;
        const branch = (ev.payload?.ref || '').replace(/^refs\/heads\//, '') || 'main';
        category = 'Updated';
        title =
          commitCount === 1
            ? `Updated "${shortName}" with a new commit on ${branch}`
            : `Updated "${shortName}" with ${commitCount} commits on ${branch}`;
        const messages = commits
          .map((c) => (c.message || '').split('\n')[0].trim())
          .filter(Boolean);
        if (messages.length > 0) {
          paragraphs.push('Latest commits:');
          messages.slice(0, 6).forEach((m) => paragraphs.push(`— ${m}`));
        } else {
          paragraphs.push(`Pushed updates to branch "${branch}" in ${repoFullName}.`);
        }
        if (matchedRepo?.description) paragraphs.push(matchedRepo.description);
        metaLines.push(`Branch: ${branch}`);
        if (matchedRepo?.language) metaLines.push(`Language: ${matchedRepo.language}`);
        coveredRepoDays.add(dayKey);
        break;
      }
      case 'ReleaseEvent': {
        const rel = ev.payload?.release;
        const tag = rel?.tag_name || '';
        const relName = rel?.name || tag || 'New release';
        category = 'Release';
        title = `Released ${relName} for "${shortName}"`;
        if (rel?.body && rel.body.trim()) {
          paragraphs.push(
            ...rel.body
              .trim()
              .split(/\n{2,}/)
              .map((p) => p.trim())
              .filter(Boolean)
              .slice(0, 6)
          );
        } else {
          paragraphs.push(`Published release ${relName} in ${repoFullName}.`);
        }
        if (tag) metaLines.push(`Tag: ${tag}`);
        if (rel?.html_url) eventUrl = rel.html_url;
        coveredRepoDays.add(dayKey);
        break;
      }
      case 'PullRequestEvent': {
        const pr = ev.payload?.pull_request;
        const action = ev.payload?.action || 'updated';
        category = 'Updated';
        title = `Pull request #${pr?.number ?? ''} ${action} in "${shortName}"`;
        paragraphs.push(pr?.title || `A pull request was ${action} on ${repoFullName}.`);
        if (pr?.body && pr.body.trim()) {
          paragraphs.push(pr.body.trim().slice(0, 420));
        }
        if (pr?.html_url) eventUrl = pr.html_url;
        break;
      }
      case 'IssuesEvent': {
        const issue = ev.payload?.issue;
        const action = ev.payload?.action || 'updated';
        category = 'News';
        title = `Issue #${issue?.number ?? ''} ${action} in "${shortName}"`;
        paragraphs.push(issue?.title || `An issue was ${action} on ${repoFullName}.`);
        if (issue?.body && issue.body.trim()) {
          paragraphs.push(issue.body.trim().slice(0, 420));
        }
        if (issue?.html_url) eventUrl = issue.html_url;
        break;
      }
      case 'PublicEvent': {
        category = 'News';
        title = `Made "${shortName}" public on GitHub`;
        paragraphs.push(
          matchedRepo?.description ||
            `The repository ${repoFullName} is now open source and publicly available.`
        );
        coveredRepoDays.add(dayKey);
        break;
      }
      case 'ForkEvent': {
        category = 'News';
        title = `Forked "${shortName}"`;
        paragraphs.push(
          matchedRepo?.description || `Repository ${repoFullName} was forked to GitHub.`
        );
        break;
      }
      default:
        continue;
    }

    if (matchedRepo) {
      metaLines.push(`Stars: ${matchedRepo.stargazers_count} · Forks: ${matchedRepo.forks_count}`);
    }

    items.push({
      id: `ev-${ev.id}`,
      date: ev.created_at,
      year,
      displayDate,
      category,
      title,
      paragraphs,
      repoName: repoFullName,
      repoUrl,
      eventUrl,
      metaLines,
    });
  }

  // Merge repository creation & latest update dates so older repos (past the 90-day Events API window)
  // and brand-new changes immediately appear accurately sorted by date and year.
  for (const repo of publicRepos) {
    const lowerName = repo.full_name.toLowerCase();

    const latestUpdateIso = repo.pushed_at || repo.updated_at;
    if (latestUpdateIso) {
      const updateDayKey = `${lowerName}:${latestUpdateIso.slice(0, 10)}`;
      if (!coveredRepoDays.has(updateDayKey)) {
        const { year, displayDate, fullTime } = formatNewsDate(latestUpdateIso);
        const isSameAsCreation = sameCalendarDay(repo.created_at, latestUpdateIso);
        items.push({
          id: `repo-upd-${repo.id}-${latestUpdateIso.slice(0, 10)}`,
          date: latestUpdateIso,
          year,
          displayDate,
          category: isSameAsCreation ? 'Created' : 'Updated',
          title: isSameAsCreation
            ? `Created repository "${repo.name}"`
            : `Updated repository "${repo.name}"`,
          paragraphs: [
            repo.description ||
              (isSameAsCreation
                ? `Published the public repository ${repo.full_name} on GitHub.`
                : `Latest public update pushed to ${repo.full_name} on GitHub.`),
            ...(repo.topics && repo.topics.length > 0
              ? [`Topics: ${repo.topics.join(', ')}`]
              : []),
          ],
          repoName: repo.full_name,
          repoUrl: repo.html_url,
          eventUrl: repo.html_url,
          metaLines: [
            `Repository: ${repo.full_name}`,
            `Date: ${fullTime}`,
            ...(repo.language ? [`Language: ${repo.language}`] : []),
            `Stars: ${repo.stargazers_count} · Forks: ${repo.forks_count}`,
          ],
        });
        coveredRepoDays.add(updateDayKey);
      }
    }

    if (repo.created_at) {
      const createDayKey = `${lowerName}:${repo.created_at.slice(0, 10)}`;
      if (!coveredRepoDays.has(createDayKey)) {
        const { year, displayDate, fullTime } = formatNewsDate(repo.created_at);
        items.push({
          id: `repo-new-${repo.id}`,
          date: repo.created_at,
          year,
          displayDate,
          category: 'Created',
          title: `Created repository "${repo.name}"`,
          paragraphs: [
            repo.description ||
              `Initial public release of ${repo.full_name} on GitHub.`,
            ...(repo.topics && repo.topics.length > 0
              ? [`Topics: ${repo.topics.join(', ')}`]
              : []),
          ],
          repoName: repo.full_name,
          repoUrl: repo.html_url,
          eventUrl: repo.html_url,
          metaLines: [
            `Repository: ${repo.full_name}`,
            `Date: ${fullTime}`,
            ...(repo.language ? [`Language: ${repo.language}`] : []),
            `Stars: ${repo.stargazers_count} · Forks: ${repo.forks_count}`,
          ],
        });
        coveredRepoDays.add(createDayKey);
      }
    }
  }

  return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

/**
 * Maps a public GitHub repository into a structured ProjectItem strictly from GitHub API fields.
 */
export function mapRepoToProject(repo: GitHubPublicRepo): ProjectItem {
  const categories: Exclude<ProjectCategory, 'All'>[] = ['Open Source'];
  const text = `${repo.name} ${repo.description || ''} ${(repo.topics || []).join(' ')}`.toLowerCase();

  if (
    text.includes('ai') ||
    text.includes('llm') ||
    text.includes('gemini') ||
    text.includes('agent') ||
    text.includes('model')
  ) {
    categories.push('Artificial Intelligence');
  }
  if (
    text.includes('web') ||
    text.includes('react') ||
    text.includes('next') ||
    text.includes('html') ||
    text.includes('css') ||
    repo.language === 'TypeScript' ||
    repo.language === 'JavaScript' ||
    repo.language === 'HTML'
  ) {
    categories.push('Web Development');
  }
  if (text.includes('auto') || text.includes('bot') || text.includes('workflow')) {
    categories.push('Automation');
  }
  if (text.includes('exp') || text.includes('lab') || text.includes('test')) {
    categories.push('Experiments');
  }
  if (
    repo.language === 'Python' ||
    repo.language === 'C++' ||
    repo.language === 'Rust' ||
    repo.language === 'Go' ||
    categories.length === 1
  ) {
    categories.push('Software');
  }

  const techs: string[] = [];
  if (repo.language) techs.push(repo.language);
  if (Array.isArray(repo.topics)) {
    repo.topics.forEach((t) => {
      if (!techs.includes(t)) techs.push(t);
    });
  }
  if (techs.length === 0) techs.push('Git', 'GitHub');

  return {
    id: `gh-${repo.id}`,
    name: repo.name,
    description: repo.description || 'Public repository on GitHub.',
    objective: repo.description || `Open-source repository: ${repo.name}.`,
    problemAddressed: repo.description || 'Software implementation and open-source development.',
    keyFeatures: [
      `Repository: ${repo.full_name}`,
      repo.language ? `Language: ${repo.language}` : 'Source code repository',
      `Stars: ${repo.stargazers_count} · Forks: ${repo.forks_count}`,
    ],
    technologies: techs,
    screenshots: [],
    developmentProcess: `Public Git repository updated ${new Date(
      repo.updated_at
    ).toLocaleDateString()}.`,
    challengesAndSolutions: 'Iterative development via Git version control.',
    status: 'In Development',
    githubRepoUrl: repo.html_url,
    liveDemoUrl: repo.homepage || undefined,
    categories,
    featured: true,
    isOpenSource: true,
  };
}
