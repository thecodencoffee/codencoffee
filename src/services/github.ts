import { GitHubPublicRepo, GitHubUserProfile, ProjectItem, ProjectCategory } from '../types';

export const DEFAULT_GITHUB_USERNAME = 'thecodencoffee';
export const FALLBACK_GITHUB_USERNAME = 'msxfury';

/**
 * Fetches public profile and strictly PUBLIC-ONLY repositories from GitHub API.
 * Automatically uses VITE_GITHUB_TOKEN from AI Studio Secrets if configured,
 * resolving the token owner's public profile and public-only repositories.
 */
export async function fetchGitHubPublicData(): Promise<{
  profile: GitHubUserProfile | null;
  repos: GitHubPublicRepo[];
  totalStars: number;
  error: string | null;
}> {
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
    try {
      const proxyRes = await fetch('/api/github', { cache: 'no-store' });
      const contentType = proxyRes.headers.get('content-type') || '';
      if (proxyRes.ok && contentType.includes('application/json')) {
        const proxyJson = await proxyRes.json();
        if (proxyJson && (proxyJson.profile || Array.isArray(proxyJson.repos))) {
          const publicOnly = (Array.isArray(proxyJson.repos) ? proxyJson.repos : []).filter(
            (r: GitHubPublicRepo) => r.private === false && r.visibility !== 'private'
          );
          return {
            profile: proxyJson.profile || null,
            repos: publicOnly,
            totalStars:
              typeof proxyJson.totalStars === 'number'
                ? proxyJson.totalStars
                : publicOnly.reduce(
                    (acc: number, r: GitHubPublicRepo) => acc + (r.stargazers_count || 0),
                    0
                  ),
            error: proxyJson.error || null,
          };
        }
      }
    } catch {
      // Fall back to direct GitHub REST API below when running without serverless route
    }

    let targetUsername = DEFAULT_GITHUB_USERNAME;
    let profileData: GitHubUserProfile | null = null;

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

    if (!profileData) {
      const profileRes = await fetch(
        `https://api.github.com/users/${encodeURIComponent(targetUsername)}`,
        { headers, cache: 'no-store' }
      );
      if (profileRes.ok) {
        profileData = (await profileRes.json()) as GitHubUserProfile;
      } else {
        const fallbackRes = await fetch(
          `https://api.github.com/users/${encodeURIComponent(FALLBACK_GITHUB_USERNAME)}`,
          { headers, cache: 'no-store' }
        );
        if (fallbackRes.ok) {
          profileData = (await fallbackRes.json()) as GitHubUserProfile;
          targetUsername = FALLBACK_GITHUB_USERNAME;
        } else {
          throw new Error(`GitHub API responded with status ${profileRes.status}.`);
        }
      }
    }

    // Always fetch strictly PUBLIC repositories via /users/{username}/repos?type=public
    const reposRes = await fetch(
      `https://api.github.com/users/${encodeURIComponent(
        targetUsername
      )}/repos?type=public&sort=updated&per_page=100`,
      { headers, cache: 'no-store' }
    );

    let rawRepos: GitHubPublicRepo[] = reposRes.ok
      ? ((await reposRes.json()) as GitHubPublicRepo[])
      : [];

    // If no token was provided and default account has 0 public repos, check msxfury
    if (!cleanToken && rawRepos.length === 0 && targetUsername !== FALLBACK_GITHUB_USERNAME) {
      const fallbackReposRes = await fetch(
        `https://api.github.com/users/${encodeURIComponent(
          FALLBACK_GITHUB_USERNAME
        )}/repos?type=public&sort=updated&per_page=100`,
        { headers, cache: 'no-store' }
      );
      if (fallbackReposRes.ok) {
        const fallbackRepos = (await fallbackReposRes.json()) as GitHubPublicRepo[];
        if (Array.isArray(fallbackRepos) && fallbackRepos.length > 0) {
          rawRepos = fallbackRepos;
          const fallbackProfileRes = await fetch(
            `https://api.github.com/users/${encodeURIComponent(FALLBACK_GITHUB_USERNAME)}`,
            { headers, cache: 'no-store' }
          );
          if (fallbackProfileRes.ok) {
            profileData = (await fallbackProfileRes.json()) as GitHubUserProfile;
          }
        }
      }
    }

    // STRICT PUBLIC-ONLY FILTER: Never allow any private repository through
    const publicOnlyRepos = (Array.isArray(rawRepos) ? rawRepos : []).filter(
      (repo) => repo.private === false && repo.visibility !== 'private'
    );

    const totalStars = publicOnlyRepos.reduce(
      (acc, repo) => acc + (repo.stargazers_count || 0),
      0
    );

    return {
      profile: profileData,
      repos: publicOnlyRepos,
      totalStars,
      error: null,
    };
  } catch (err) {
    return {
      profile: null,
      repos: [],
      totalStars: 0,
      error: err instanceof Error ? err.message : 'Unable to reach GitHub API.',
    };
  }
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
