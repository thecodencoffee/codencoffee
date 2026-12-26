export default async function handler(req, res) {
  const DEFAULT_USERNAME = 'thecodencoffee';
  const FALLBACK_USERNAME = 'msxfury';

  const token = (
    process.env.GITHUB_TOKEN ||
    process.env.VITE_GITHUB_TOKEN ||
    ''
  ).trim();

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'codencoffee-portal',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    let targetUsername = DEFAULT_USERNAME;
    let profileData = null;

    if (token) {
      const authRes = await fetch('https://api.github.com/user', {
        headers,
      });
      if (authRes.ok) {
        const authUser = await authRes.json();
        if (authUser && authUser.login) {
          targetUsername = authUser.login;
          profileData = authUser;
        }
      }
    }

    if (!profileData) {
      let profileRes = await fetch(
        `https://api.github.com/users/${encodeURIComponent(targetUsername)}`,
        { headers }
      );
      if (!profileRes.ok && targetUsername === DEFAULT_USERNAME) {
        targetUsername = FALLBACK_USERNAME;
        profileRes = await fetch(
          `https://api.github.com/users/${encodeURIComponent(targetUsername)}`,
          { headers }
        );
      }
      if (!profileRes.ok) {
        return res
          .status(profileRes.status)
          .json({ error: `GitHub API returned ${profileRes.status}` });
      }
      profileData = await profileRes.json();
    }

    const [reposRes, eventsRes] = await Promise.all([
      fetch(
        `https://api.github.com/users/${encodeURIComponent(
          targetUsername
        )}/repos?type=public&sort=updated&per_page=100`,
        { headers }
      ),
      fetch(
        `https://api.github.com/users/${encodeURIComponent(
          targetUsername
        )}/events/public?per_page=100`,
        { headers }
      ),
    ]);

    let publicEvents = [];
    if (eventsRes.ok) {
      const rawEvents = await eventsRes.json();
      if (Array.isArray(rawEvents)) {
        publicEvents = rawEvents.filter((ev) => ev && ev.public !== false);
      }
    }

    if (!reposRes.ok) {
      return res.status(200).json({
        profile: profileData,
        repos: [],
        events: publicEvents,
        totalStars: 0,
        error: `Failed to fetch repositories (${reposRes.status})`,
      });
    }

    const rawRepos = await reposRes.json();
    const publicRepos = Array.isArray(rawRepos)
      ? rawRepos.filter(
          (repo) => repo && repo.private === false && repo.visibility !== 'private'
        )
      : [];

    const totalStars = publicRepos.reduce(
      (acc, r) => acc + (r.stargazers_count || 0),
      0
    );

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      profile: profileData,
      repos: publicRepos,
      events: publicEvents,
      totalStars,
      error: null,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'GitHub proxy error',
    });
  }
}
