import React, { useState } from 'react';
import {
  ExploringEntry,
  GitHubPublicRepo,
  GitHubUserProfile,
  PageKey,
  ProjectItem,
} from '../types';
import { SpreadingButton } from './SpreadingButton';
import {
  OfficialEmailSvg,
  OfficialGithubSvg,
  OfficialInstagramSvg,
} from './Icons';
import { ScrollDrawnFace } from './ScrollDrawnFace';

interface HomePageProps {
  onNavigate: (page: PageKey) => void;
  onOpenProjectDetail: (projectId: string) => void;
  projects: ProjectItem[];
  githubProfile: GitHubUserProfile | null;
  githubRepos: GitHubPublicRepo[];
  totalStars: number;
  githubLoading: boolean;
  exploringEntries: ExploringEntry[];
}

const WHAT_I_DO = [
  {
    title: 'Artificial Intelligence',
    description:
      'Exploring AI models, LLM integrations, intelligent applications, AI assistants, and agent-based systems.',
  },
  {
    title: 'Software Development',
    description:
      'Building websites, web applications, software tools, backend systems, and digital platforms.',
  },
  {
    title: 'Automation',
    description:
      'Creating automated workflows, integrating APIs, experimenting with AI agents, and simplifying complex processes.',
  },
  {
    title: 'UI/UX Design',
    description:
      'Designing modern interfaces, interactive experiences, visual systems, and functional digital products.',
  },
  {
    title: 'Open Source',
    description:
      'Exploring open-source technologies, developing software tools, and contributing to the developer ecosystem.',
  },
];

const TECHNOLOGIES_AND_TOOLS = [
  'Python',
  'JavaScript',
  'TypeScript',
  'React',
  'Next.js',
  'Node.js',
  'Supabase',
  'Git',
  'GitHub',
  'Gemini',
  'NVIDIA NIM',
  'Figma',
];

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onOpenProjectDetail,
  projects,
  githubProfile,
  githubRepos,
  totalStars,
  githubLoading,
  exploringEntries,
}) => {
  const [activeDisciplineIndex, setActiveDisciplineIndex] = useState<number>(0);

  const featuredProjects = projects.slice(0, 4);
  const recentRepos = [...githubRepos]
    .sort(
      (a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    )
    .slice(0, 4);

  const contributionWeeks = React.useMemo(() => {
    const activityMap = new Map<string, number>();
    githubRepos.forEach((repo) => {
      if (repo.updated_at) {
        const dayKey = repo.updated_at.slice(0, 10);
        activityMap.set(dayKey, (activityMap.get(dayKey) || 0) + 2);
      }
      if (repo.pushed_at) {
        const pushKey = repo.pushed_at.slice(0, 10);
        activityMap.set(pushKey, (activityMap.get(pushKey) || 0) + 2);
      }
    });

    const today = new Date();
    const weeks: { date: string; level: number }[][] = [];
    for (let w = 51; w >= 0; w--) {
      const week: { date: string; level: number }[] = [];
      for (let d = 0; d < 7; d++) {
        const cellDate = new Date(today);
        cellDate.setDate(today.getDate() - (w * 7 + (6 - d)));
        const iso = cellDate.toISOString().slice(0, 10);
        const count = activityMap.get(iso) || 0;
        const level = count >= 4 ? 3 : count >= 2 ? 2 : count >= 1 ? 1 : 0;
        week.push({ date: iso, level });
      }
      weeks.push(week);
    }
    return weeks;
  }, [githubRepos]);

  const activeDiscipline = WHAT_I_DO[activeDisciplineIndex] || WHAT_I_DO[0];

  return (
    <div className="w-full space-y-16 sm:space-y-20">
      {/* 1. Reference-Inspired Hero Section with Center Console Box Inside the Horizon Arc */}
      <section
        aria-labelledby="home-hero-title"
        className="w-full pt-4 sm:pt-8 pb-6 flex flex-col items-center text-center space-y-8"
      >
        {/* Main Centered Headline & Subtitle */}
        <div className="max-w-3xl mx-auto space-y-4 px-2">
          <h1
            id="home-hero-title"
            className="text-3xl sm:text-5xl lg:text-6xl font-bold text-white tracking-tight leading-[1.12]"
          >
            Building Ideas Into{' '}
            <span className="italic font-normal text-white">
              Digital Reality.
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-white/75 leading-relaxed max-w-2xl mx-auto">
            I&apos;m codeNcoffee, an independent developer passionate about
            Artificial Intelligence, software development, automation, and
            creating meaningful digital experiences.
          </p>
        </div>

        {/* Central Dark Console Card Positioned Under the Glowing Horizon Crest */}
        <div className="w-full max-w-3xl mx-auto rounded-2xl bg-[#070707]/95 backdrop-blur-md border border-white/15 p-5 sm:p-7 text-left shadow-[0_20px_90px_rgba(0,0,0,0.9)] space-y-6">
          <div className="space-y-2">
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
              I explore emerging technologies, experiment with new ideas, and
              turn concepts into functional software.
            </p>
            <p className="text-xs text-white/50 leading-relaxed">
              {activeDiscipline.title}: {activeDiscipline.description}
            </p>
          </div>

          {/* Bottom Console Toolbar */}
          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {WHAT_I_DO.map((item, idx) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => setActiveDisciplineIndex(idx)}
                  className={`px-3 py-1.5 rounded-full text-[11px] transition-colors cursor-pointer ${
                    activeDisciplineIndex === idx
                      ? 'bg-white/15 text-white font-semibold'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  {item.title}
                </button>
              ))}
            </div>

            <SpreadingButton
              size="sm"
              onClick={() => onNavigate('projects')}
              className="shadow-[0_0_25px_rgba(255,255,255,0.18)]"
            >
              <span>Explore Projects</span>
              <span aria-hidden="true">✦</span>
            </SpreadingButton>
          </div>
        </div>

        {/* Capsule Quick-Action Pills Below the Console Box */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <SpreadingButton size="sm" onClick={() => onNavigate('projects')}>
            Explore Projects
          </SpreadingButton>
          <SpreadingButton size="sm" onClick={() => onNavigate('discovery')}>
            Discover More
          </SpreadingButton>
          <SpreadingButton
            size="sm"
            href="https://github.com/thecodencoffee"
          >
            <OfficialGithubSvg className="w-3.5 h-3.5" />
            <span>Explore My GitHub</span>
          </SpreadingButton>
        </div>
      </section>

      {/* 2. Featured Projects Row (4-Column Dark Visual Cards Inspired by "Recently viewed" in Reference) */}
      <section aria-labelledby="featured-projects-title" className="w-full space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2
              id="featured-projects-title"
              className="text-base sm:text-xl font-bold text-white tracking-tight"
            >
              Featured Projects
            </h2>
            <p className="text-xs text-white/55 mt-0.5">
              A selection of projects, experiments, and products I&apos;ve been
              working on.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-white/75 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <span>View All Projects</span>
            <span aria-hidden="true">&rarr;</span>
          </button>
        </div>

        {featuredProjects.length === 0 ? (
          <div className="rounded-2xl bg-[#080808] border border-white/10 p-6 text-xs text-white/60">
            {githubLoading ? 'Loading projects...' : 'No projects available.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
            {featuredProjects.map((project, idx) => (
              <div
                key={project.id}
                onClick={() => onOpenProjectDetail(project.id)}
                className="group rounded-2xl bg-[#080808] border border-white/10 hover:border-white/30 transition-all overflow-hidden flex flex-col justify-between cursor-pointer"
              >
                {/* Top Dark Visual Preview Frame */}
                <div className="relative h-48 p-5 flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#121212] via-[#070707] to-[#030303] border-b border-white/10">
                  {/* Subtle Monochrome Geometric Light Accent Inside Card */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -bottom-10 w-40 h-40 rounded-full border border-white/15 bg-gradient-to-tr from-white/10 to-transparent group-hover:scale-110 transition-transform duration-500"
                  />
                  {idx % 2 === 1 && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute right-4 top-6 w-20 h-32 border-l border-t border-white/10 rotate-12"
                    />
                  )}

                  {/* Top Category Tag */}
                  <div className="relative z-10">
                    <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-[10px] text-white/80">
                      {project.categories[0] || 'Software'}
                    </span>
                  </div>

                  {/* Project Title & Summary Overlaid in Visual Box */}
                  <div className="relative z-10 space-y-1.5">
                    <h3 className="text-base sm:text-lg font-bold text-white tracking-tight truncate">
                      {project.name}
                    </h3>
                    <p className="text-[11px] text-white/60 line-clamp-2 leading-relaxed">
                      {project.description}
                    </p>
                  </div>
                </div>

                {/* Card Footer Row */}
                <div className="px-5 py-3.5 flex items-center justify-between gap-2 bg-[#060606]">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {project.name}
                    </div>
                    <div className="text-[11px] text-white/45 truncate">
                      {project.technologies.slice(0, 3).join(' · ')}
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className="text-white/50 group-hover:text-white transition-colors text-sm"
                  >
                    &rarr;
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. About Me (with Exact Rim-Lit Face Silhouette) */}
      <section
        aria-labelledby="about-me-title"
        className="w-full pt-8 border-t border-white/10"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Column: About Me Text Content */}
          <div className="lg:col-span-7 space-y-5">
            <h2
              id="about-me-title"
              className="text-lg sm:text-2xl font-bold text-white tracking-tight"
            >
              About Me
            </h2>
            <div className="space-y-4 text-xs sm:text-sm text-white/75 leading-relaxed">
              <p>
                I&apos;m an independent developer with a strong interest in
                technology, AI, and software engineering.
              </p>
              <p>
                I enjoy building websites, developing software applications,
                experimenting with AI models, integrating APIs, creating
                automation systems, and designing modern digital experiences.
              </p>
              <p>
                My approach to development revolves around curiosity,
                experimentation, problem-solving, and continuous learning.
              </p>
              <p className="text-white font-semibold">
                I believe the best way to understand technology is to build with
                it.
              </p>
            </div>
          </div>

          {/* Right Column: Exact Rim-Lit Face Drawn Live on Scroll Up/Down */}
          <div className="lg:col-span-5 flex items-center justify-center lg:justify-end">
            <ScrollDrawnFace />
          </div>
        </div>
      </section>

      {/* 4. What I Do */}
      <section
        aria-labelledby="what-i-do-title"
        className="w-full space-y-5 pt-6 border-t border-white/10"
      >
        <h2
          id="what-i-do-title"
          className="text-lg sm:text-2xl font-bold text-white tracking-tight"
        >
          What I Do
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 w-full">
          {WHAT_I_DO.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl bg-[#090909] border border-white/10 p-6 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <h3 className="text-sm sm:text-base font-bold text-white">
                  {item.title}
                </h3>
                <p className="text-xs text-white/65 leading-relaxed">
                  {item.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. GitHub Overview */}
      <section
        aria-labelledby="github-overview-title"
        className="w-full space-y-6 pt-6 border-t border-white/10"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="github-overview-title"
              className="text-lg sm:text-2xl font-bold text-white tracking-tight"
            >
              GitHub Overview
            </h2>
            <p className="text-xs text-white/60">
              My development activity, repositories, and open-source
              experiments.
            </p>
          </div>
          <SpreadingButton size="sm" href="https://github.com/thecodencoffee">
            <OfficialGithubSvg className="w-4 h-4" />
            <span>Explore My GitHub</span>
          </SpreadingButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          <div className="rounded-2xl bg-[#090909] border border-white/10 p-5 flex items-center gap-3.5 min-w-0">
            {githubProfile?.avatar_url ? (
              <img
                src={githubProfile.avatar_url}
                alt={githubProfile.login}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                <OfficialGithubSvg className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[11px] text-white/50">GitHub profile</div>
              <div className="text-xs sm:text-sm font-bold text-white truncate">
                {githubProfile?.login || 'thecodencoffee'}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#090909] border border-white/10 p-5 flex items-center justify-between">
            <span className="text-xs text-white/60">Public repositories</span>
            <span className="text-base sm:text-xl font-bold text-white">
              {githubLoading
                ? '...'
                : githubProfile?.public_repos ?? githubRepos.length}
            </span>
          </div>

          <div className="rounded-2xl bg-[#090909] border border-white/10 p-5 flex items-center justify-between">
            <span className="text-xs text-white/60">Followers</span>
            <span className="text-base sm:text-xl font-bold text-white">
              {githubLoading ? '...' : githubProfile?.followers ?? 0}
            </span>
          </div>

          <div className="rounded-2xl bg-[#090909] border border-white/10 p-5 flex items-center justify-between">
            <span className="text-xs text-white/60">Total stars</span>
            <span className="text-base sm:text-xl font-bold text-white">
              {githubLoading ? '...' : totalStars}
            </span>
          </div>
        </div>

        {/* Contribution Graph */}
        <div className="rounded-2xl bg-[#090909] border border-white/10 p-6 space-y-3 w-full">
          <div className="text-xs text-white/60">Contribution graph</div>
          <div className="overflow-x-auto pb-1">
            <div className="flex gap-1.5 min-w-max justify-between w-full">
              {contributionWeeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-1.5">
                  {week.map((day) => {
                    const bgClass =
                      day.level === 3
                        ? 'bg-white'
                        : day.level === 2
                        ? 'bg-white/65'
                        : day.level === 1
                        ? 'bg-white/35'
                        : 'bg-white/10';
                    return (
                      <div
                        key={day.date}
                        title={day.date}
                        className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full ${bgClass}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recently Updated Repositories */}
        <div className="space-y-3 w-full">
          <h3 className="text-xs sm:text-sm font-bold text-white/80">
            Recently updated repositories
          </h3>
          {recentRepos.length === 0 ? (
            <div className="rounded-2xl bg-[#090909] border border-white/10 p-5 text-xs text-white/55">
              {githubLoading
                ? 'Fetching recently updated public repositories...'
                : 'No public repositories found.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
              {recentRepos.map((repo) => (
                <a
                  key={repo.id}
                  href={repo.html_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-2xl bg-[#090909] border border-white/10 hover:border-white/30 transition-colors p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="text-xs sm:text-sm font-bold text-white truncate">
                      {repo.name}
                    </div>
                    <p className="text-xs text-white/60 line-clamp-2">
                      {repo.description || 'Public GitHub repository.'}
                    </p>
                  </div>
                  <div className="text-[11px] text-white/45">
                    {repo.language || 'Code'} · ★ {repo.stargazers_count} ·{' '}
                    {new Date(repo.updated_at).toLocaleDateString()}
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 6. Technologies & Tools */}
      <section
        aria-labelledby="tech-tools-title"
        className="w-full space-y-4 pt-6 border-t border-white/10"
      >
        <div className="space-y-1">
          <h2
            id="tech-tools-title"
            className="text-lg sm:text-2xl font-bold text-white tracking-tight"
          >
            Technologies &amp; Tools
          </h2>
          <p className="text-xs text-white/60">
            Technologies I work with and explore.
          </p>
        </div>

        <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
          {TECHNOLOGIES_AND_TOOLS.join(' · ')}
        </p>
      </section>

      {/* 7. Currently Exploring */}
      <section
        aria-labelledby="home-exploring-title"
        className="w-full space-y-5 pt-6 border-t border-white/10"
      >
        <h2
          id="home-exploring-title"
          className="text-lg sm:text-2xl font-bold text-white tracking-tight"
        >
          Currently Exploring
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 w-full">
          {exploringEntries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-2xl bg-[#090909] border border-white/10 p-5 flex items-center justify-between gap-3"
            >
              <span className="text-xs sm:text-sm text-white font-medium">
                {entry.title}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 8. Let's Build Something Interesting. */}
      <section
        aria-labelledby="home-cta-title"
        className="w-full space-y-5 pt-6 border-t border-white/10"
      >
        <div className="space-y-2">
          <h2
            id="home-cta-title"
            className="text-xl sm:text-3xl font-bold text-white tracking-tight"
          >
            Let&apos;s Build Something Interesting.
          </h2>
          <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
            Have an interesting idea, a project to discuss, or something worth
            exploring?
          </p>
          <p className="text-xs sm:text-sm text-white/65 leading-relaxed">
            I&apos;m always interested in discovering new possibilities through
            technology.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <SpreadingButton
            size="md"
            href="https://github.com/thecodencoffee"
            ariaLabel="GitHub"
          >
            <OfficialGithubSvg className="w-4 h-4" />
            <span>GitHub</span>
          </SpreadingButton>

          <SpreadingButton
            size="md"
            href="https://instagram.com/_codencoffee_"
            ariaLabel="Instagram"
          >
            <OfficialInstagramSvg className="w-4 h-4" />
            <span>Instagram</span>
          </SpreadingButton>

          <SpreadingButton
            size="md"
            href="mailto:thekylex25@gmail.com"
            ariaLabel="Email thekylex25@gmail.com"
          >
            <OfficialEmailSvg className="w-4 h-4" />
            <span>Email</span>
          </SpreadingButton>
        </div>
      </section>
    </div>
  );
};
