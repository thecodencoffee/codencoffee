/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { SpreadingButton } from './components/SpreadingButton';
import { BlueRobotSkeleton } from './components/BlueRobotSkeleton';
import { HomePage } from './components/HomePage';
import { NewsPage } from './components/NewsPage';
import { DiscoveryPage } from './components/DiscoveryPage';
import { ProjectsPage } from './components/ProjectsPage';
import { HeroMatrixBackground } from './components/HeroMatrixBackground';
import { MessyWhiteFlow } from './components/MessyWhiteFlow';
import { SocialDotOrb } from './components/SocialDotOrb';
import {
  DiscordRedirectPayload,
  DiscordVerificationView,
} from './components/DiscordVerificationView';
import {
  CodeNCoffeeLogoSvg,
  OfficialEmailSvg,
  OfficialGithubSvg,
  OfficialInstagramSvg,
} from './components/Icons';
import {
  fetchGitHubPublicData,
  mapRepoToProject,
  readCachedGitHubData,
} from './services/github';
import {
  ExploringEntry,
  GitHubPublicEvent,
  GitHubPublicRepo,
  GitHubUserProfile,
  PageKey,
  ProjectItem,
} from './types';

const INITIAL_EXPLORING_ENTRIES: ExploringEntry[] = [
  {
    id: 'exp-1',
    title: 'AI and LLM infrastructure',
    description:
      'Exploring model inference optimization, LLM API pipelines, and scalable AI runtime execution.',
    category: 'Artificial Intelligence',
    status: 'In Development',
  },
  {
    id: 'exp-2',
    title: 'Intelligent AI applications',
    description:
      'Building practical software interfaces powered by Gemini, NVIDIA NIM, and multimodal models.',
    category: 'Artificial Intelligence',
    status: 'Experimental',
  },
  {
    id: 'exp-3',
    title: 'AI agents and automation',
    description:
      'Experimenting with autonomous agent workflows, API orchestration, and task automation.',
    category: 'Automation',
    status: 'In Development',
  },
  {
    id: 'exp-4',
    title: 'Modern web development',
    description:
      'Developing responsive applications with React, Next.js, TypeScript, and clean UI systems.',
    category: 'Web Development',
    status: 'In Development',
  },
  {
    id: 'exp-5',
    title: 'Backend architecture',
    description:
      'Designing API services, Node.js and Supabase database schemas, and reliable server workflows.',
    category: 'Software Engineering',
    status: 'Experimental',
  },
  {
    id: 'exp-6',
    title: 'Real-time communication systems',
    description:
      'Investigating WebRTC protocols, low-latency event streams, and live state synchronization.',
    category: 'Systems',
    status: 'Concept',
  },
  {
    id: 'exp-7',
    title: 'Open-source technologies',
    description:
      'Exploring community-driven developer tools, open-source AI ecosystems, and reusable libraries.',
    category: 'Open Source',
    status: 'In Development',
  },
];

const STORAGE_KEYS = {
  EXPLORING: 'codencoffee_exploring_entries_v1',
  ACTIVE_PAGE: 'codencoffee_active_page_v1',
};

const VALID_PAGES: PageKey[] = ['home', 'news', 'discovery', 'projects', 'social'];

function readInitialDiscordRedirect(): DiscordRedirectPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const guildId = params.get('guild_id');
    const permissions = params.get('permissions');
    const state = params.get('state');
    const error = params.get('error');
    const errorDescription = params.get('error_description');

    if (!code && !guildId && !error) {
      return null;
    }

    // Immediately strip sensitive OAuth query params from the browser URL bar
    const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
    window.history.replaceState({}, document.title, cleanUrl);

    return {
      code,
      guildId,
      permissions,
      state,
      error,
      errorDescription,
    };
  } catch {
    return null;
  }
}

export default function App() {
  const appRootRef = useRef<HTMLDivElement | null>(null);
  const [discordRedirect, setDiscordRedirect] =
    useState<DiscordRedirectPayload | null>(() => readInitialDiscordRedirect());
  const [activePage, setActivePage] = useState<PageKey>(() => {
    try {
      const savedPage = sessionStorage.getItem(STORAGE_KEYS.ACTIVE_PAGE) as PageKey | null;
      if (savedPage && VALID_PAGES.includes(savedPage)) {
        return savedPage;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'home';
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [navTheme, setNavTheme] = useState<'dark' | 'light'>('dark');

  const initialGitHubCache = React.useMemo(() => readCachedGitHubData(), []);
  const [githubProfile, setGithubProfile] = useState<GitHubUserProfile | null>(
    () => initialGitHubCache?.profile ?? null
  );
  const [githubRepos, setGithubRepos] = useState<GitHubPublicRepo[]>(
    () => initialGitHubCache?.repos ?? []
  );
  const [githubEvents, setGithubEvents] = useState<GitHubPublicEvent[]>(
    () => initialGitHubCache?.events ?? []
  );
  const [totalStars, setTotalStars] = useState<number>(
    () => initialGitHubCache?.totalStars ?? 0
  );
  const [githubLoading, setGithubLoading] = useState<boolean>(
    () => !initialGitHubCache || initialGitHubCache.repos.length === 0
  );
  const [githubError, setGithubError] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );

  const [exploringEntries, setExploringEntries] = useState<ExploringEntry[]>(
    () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.EXPLORING);
        return saved
          ? (JSON.parse(saved) as ExploringEntry[])
          : INITIAL_EXPLORING_ENTRIES;
      } catch {
        return INITIAL_EXPLORING_ENTRIES;
      }
    }
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.EXPLORING,
        JSON.stringify(exploringEntries)
      );
    } catch {
      // Ignore storage errors
    }
  }, [exploringEntries]);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEYS.ACTIVE_PAGE, activePage);
    } catch {
      // Ignore storage errors
    }
  }, [activePage]);

  const lastGitHubFetchRef = useRef<number>(0);

  const loadGitHubData = useCallback(async (silent = false, force = false) => {
    const now = Date.now();
    if (!force && silent && now - lastGitHubFetchRef.current < 60_000) {
      return;
    }
    lastGitHubFetchRef.current = now;
    if (!silent) {
      setGithubLoading(true);
    }
    const result = await fetchGitHubPublicData();
    if (
      result.profile ||
      result.repos.length > 0 ||
      result.events.length > 0 ||
      !silent
    ) {
      setGithubProfile(result.profile);
      setGithubRepos(result.repos);
      setGithubEvents(result.events);
      setTotalStars(result.totalStars);
      setGithubError(result.error);
    }
    if (!silent) {
      setGithubLoading(false);
    }
  }, []);

  // Initial fetch (silent if cached repos are already hydrated) + gentle 5-minute refresh & 60s-throttled focus refresh
  useEffect(() => {
    loadGitHubData(Boolean(initialGitHubCache && initialGitHubCache.repos.length > 0), true);

    const intervalId = window.setInterval(() => {
      loadGitHubData(true, false);
    }, 300_000);

    const handleFocus = () => {
      loadGitHubData(true, false);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadGitHubData(true, false);
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadGitHubData]);

  const allProjects: ProjectItem[] = React.useMemo(() => {
    return githubRepos
      .filter((r) => r.private === false && r.visibility !== 'private')
      .map((repo) => mapRepoToProject(repo));
  }, [githubRepos]);

  useEffect(() => {
    if (!isLoading) return;
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 550);
    return () => clearTimeout(timer);
  }, [activePage, isLoading]);

  const navigateTo = useCallback(
    (nextPage: PageKey) => {
      setMobileMenuOpen(false);
      setDiscordRedirect(null);
      if (nextPage !== 'home') setNavTheme('dark');
      setIsLoading(true);
      setActivePage(nextPage);
      loadGitHubData(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (nextPage === activePage) {
        setTimeout(() => {
          setIsLoading(false);
        }, 550);
      }
    },
    [activePage, loadGitHubData]
  );

  const handleOpenProjectDetailFromHome = (projectId: string) => {
    setSelectedProjectId(projectId);
    navigateTo('projects');
  };

  const handleUpdateExploring = (updated: ExploringEntry) => {
    setExploringEntries((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  };

  const handleContinueFromDiscord = useCallback(() => {
    setDiscordRedirect(null);
    setActivePage('home');
    setIsLoading(false);
    window.scrollTo(0, 0);
  }, []);

  const navItems: { key: PageKey; label: string }[] = [
    { key: 'home', label: 'Home' },
    { key: 'news', label: 'News' },
    { key: 'discovery', label: 'Discovery' },
    { key: 'projects', label: 'Projects' },
    { key: 'social', label: 'Social' },
  ];

  return (
    <div
      ref={appRootRef}
      className="min-h-screen w-full bg-[#020202] text-white flex flex-col selection:bg-white selection:text-black relative"
    >
      {/* Full-Width Top Navigation Inspired by Reference Layout (Top-Left Logo + Centered Links + Right Icon) */}
      <header
        className={`fixed top-0 inset-x-0 z-50 w-full bg-transparent px-4 sm:px-8 lg:px-12 pt-5 sm:pt-7 flex items-center justify-between gap-4 transition-colors duration-300 ${
          navTheme === 'light' && activePage === 'home' ? 'text-[#0a0b0d]' : 'text-white'
        }`}
      >
        {/* Zone 1: Top-Left codencoffee Logo */}
        <button
          type="button"
          onClick={() => navigateTo('home')}
          aria-label="codencoffee Home"
          className={`inline-flex items-center gap-2.5 text-left transition-colors cursor-pointer shrink-0 w-fit focus-visible:outline-none ${
            navTheme === 'light' && activePage === 'home'
              ? 'text-[#0a0b0d] hover:text-black/75'
              : 'text-white hover:text-white/85'
          }`}
        >
          <CodeNCoffeeLogoSvg
            className={`w-7 h-7 shrink-0 ${
              navTheme === 'light' && activePage === 'home' ? 'text-[#0a0b0d]' : 'text-white'
            }`}
          />
          <span className="text-sm sm:text-base font-bold tracking-tight whitespace-nowrap">
            codencoffee
          </span>
        </button>

        {/* Zone 2: Centered Compact Navigation Links */}
        <nav
          aria-label="Primary pages"
          className="hidden sm:flex items-center justify-center gap-2 md:gap-4"
        >
          {navItems.map((item) => {
            const isLightNav = navTheme === 'light' && activePage === 'home';
            const isActive = activePage === item.key;
            return (
              <SpreadingButton
                key={item.key}
                size="sm"
                active={isActive}
                inverted={isLightNav}
                onClick={() => navigateTo(item.key)}
                className="!border-transparent !bg-transparent"
              >
                {item.label}
              </SpreadingButton>
            );
          })}
        </nav>

        {/* Zone 3: Minimal Top-Right GitHub Icon Action */}
        <div className="hidden sm:flex items-center justify-end shrink-0">
          <a
            href="https://github.com/thecodencoffee"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              navTheme === 'light' && activePage === 'home'
                ? 'text-[#0a0b0d]/80 hover:text-[#0a0b0d] hover:bg-black/10'
                : 'text-white/75 hover:text-white hover:bg-white/10'
            }`}
          >
            <OfficialGithubSvg className="w-4 h-4" />
          </a>
        </div>
      </header>

      {/* Full-Width Edge-to-Edge Main Content Viewport */}
      <main
        className={`relative flex-1 w-full flex flex-col overflow-x-clip ${
          activePage === 'home'
            ? 'px-0 py-0'
            : activePage === 'news'
            ? 'px-0 pt-24 sm:pt-28 pb-8 sm:pb-12'
            : 'px-4 sm:px-8 lg:px-12 pt-24 sm:pt-28 pb-8 sm:pb-12'
        }`}
      >
        {discordRedirect ? (
          <div className="relative z-10 w-full">
            <DiscordVerificationView
              redirect={discordRedirect}
              onDismiss={handleContinueFromDiscord}
            />
          </div>
        ) : isLoading ? (
          <div className="relative z-10 w-full">
            <BlueRobotSkeleton page={activePage} />
          </div>
        ) : (
          <>
            {/* Animated concave curved mosaic grid background across Discovery, Projects, and Social (Home manages its own scroll-fade instance; News keeps its dedicated grid) */}
            {activePage !== 'home' && activePage !== 'news' && (
              <HeroMatrixBackground />
            )}
            {/* Real-time pure white horizon arc on Home, Discovery, and Projects */}
            {activePage !== 'social' && activePage !== 'news' && (
              <MessyWhiteFlow page={activePage} />
            )}
            <div className="relative w-full transition-opacity duration-300 ease-out opacity-100">
              {activePage === 'home' && (
                <HomePage
                  onNavigate={navigateTo}
                  onOpenProjectDetail={handleOpenProjectDetailFromHome}
                  onNavThemeChange={setNavTheme}
                  projects={allProjects}
                  githubProfile={githubProfile}
                  githubRepos={githubRepos}
                  totalStars={totalStars}
                  githubLoading={githubLoading}
                  exploringEntries={exploringEntries}
                />
              )}

              {activePage === 'news' && (
                <NewsPage
                  githubEvents={githubEvents}
                  githubRepos={githubRepos}
                  githubLoading={githubLoading}
                  githubError={githubError}
                  onRefresh={() => loadGitHubData(false, true)}
                />
              )}

              {activePage === 'discovery' && (
                <div className="relative z-10 w-full">
                  <DiscoveryPage
                    exploringEntries={exploringEntries}
                    onUpdateExploring={handleUpdateExploring}
                  />
                </div>
              )}

              {activePage === 'projects' && (
                <div className="relative z-10 w-full">
                  <ProjectsPage
                    projects={allProjects}
                    selectedProjectId={selectedProjectId}
                    onSelectProject={setSelectedProjectId}
                    githubRepos={githubRepos}
                    githubLoading={githubLoading}
                    githubError={githubError}
                  />
                </div>
              )}

              {activePage === 'social' && (
                <section
                  aria-label="Social"
                  className="relative z-10 w-full py-4 sm:py-8 flex flex-col items-center justify-center"
                >
                  {/* 3-Column Network Layout: Left Instagram Node | Center 3D Animated Dot Orb | Right GitHub Node */}
                  <div className="relative w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-center gap-6 lg:gap-4">
                    {/* Left Node: Instagram Card + Horizontal Connector Line to Center Dot Orb */}
                    <div className="lg:col-span-4 flex items-center justify-center lg:justify-end order-2 lg:order-1">
                      <div className="w-full max-w-md h-16 sm:h-20 rounded-full bg-[#0A0A0A] border border-white/12 px-6 sm:px-7 flex items-center justify-between gap-4 shadow-[0_0_30px_rgba(0,0,0,0.8)]">
                        <div className="flex items-center gap-3 min-w-0">
                          <OfficialInstagramSvg className="w-5 h-5 text-white shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-semibold text-white truncate">
                              Instagram
                            </div>
                            <div className="text-[11px] text-white/55 truncate">
                              instagram.com/_codencoffee_
                            </div>
                          </div>
                        </div>
                        <SpreadingButton
                          size="sm"
                          href="https://instagram.com/_codencoffee_"
                          ariaLabel="Instagram"
                        >
                          <OfficialInstagramSvg className="w-4 h-4" />
                          <span>Open</span>
                        </SpreadingButton>
                      </div>
                      {/* Subtle connector trace into the dot orb on desktop */}
                      <div
                        aria-hidden="true"
                        className="hidden lg:block w-10 h-px bg-gradient-to-r from-white/15 to-white/45 shrink-0"
                      />
                    </div>

                    {/* Center Piece: 3D Animated White Particle-Dot Orb & Cradling Streams */}
                    <div className="lg:col-span-4 flex items-center justify-center order-1 lg:order-2">
                      <SocialDotOrb />
                    </div>

                    {/* Right Node: Horizontal Connector Line + GitHub Card */}
                    <div className="lg:col-span-4 flex items-center justify-center lg:justify-start order-3">
                      {/* Subtle connector trace from the dot orb on desktop */}
                      <div
                        aria-hidden="true"
                        className="hidden lg:block w-10 h-px bg-gradient-to-l from-white/15 to-white/45 shrink-0"
                      />
                      <div className="w-full max-w-md h-16 sm:h-20 rounded-full bg-[#0A0A0A] border border-white/12 px-6 sm:px-7 flex items-center justify-between gap-4 shadow-[0_0_30px_rgba(0,0,0,0.8)]">
                        <div className="flex items-center gap-3 min-w-0">
                          <OfficialGithubSvg className="w-5 h-5 text-white shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-semibold text-white truncate">
                              GitHub
                            </div>
                            <div className="text-[11px] text-white/55 truncate">
                              github.com/thecodencoffee
                            </div>
                          </div>
                        </div>
                        <SpreadingButton
                          size="sm"
                          href="https://github.com/thecodencoffee"
                          ariaLabel="GitHub"
                        >
                          <OfficialGithubSvg className="w-4 h-4" />
                          <span>Open</span>
                        </SpreadingButton>
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </div>
          </>
        )}
      </main>

      {/* Official Global Footer on Every Page */}
      <footer className={`relative z-40 w-full px-4 sm:px-8 lg:px-12 pt-12 pb-10 border-t border-white/10 bg-[#020202] ${activePage === 'home' ? 'mt-0' : 'mt-16'}`}>
        <div className="w-full space-y-10">
          {/* Top Professional Grid: Big Brand + Structured Page Links + Social Links */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            {/* Brand Column */}
            <div className="md:col-span-6 space-y-3">
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white hover:text-white/85 transition-colors cursor-pointer text-left block"
              >
                codencoffee
              </button>
              <p className="text-xs sm:text-sm text-white/60 max-w-md leading-relaxed">
                Building Ideas Into Digital Reality.
              </p>
            </div>

            {/* Pages Navigation Column */}
            <div className="md:col-span-3 space-y-3">
              <div className="text-xs font-bold text-white/45">Pages</div>
              <nav
                aria-label="Footer pages"
                className="flex flex-col space-y-2.5"
              >
                {navItems.map((item) => (
                  <button
                    key={`footer-${item.key}`}
                    type="button"
                    onClick={() => navigateTo(item.key)}
                    className={`text-left text-xs sm:text-sm transition-colors cursor-pointer w-fit ${
                      activePage === item.key
                        ? 'text-white font-bold'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>

            {/* Social & Contact Column */}
            <div className="md:col-span-3 space-y-3">
              <div className="text-xs font-bold text-white/45">Social</div>
              <div className="flex flex-col space-y-2.5">
                <a
                  href="https://github.com/thecodencoffee"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-white/65 hover:text-white transition-colors w-fit"
                >
                  <OfficialGithubSvg className="w-4 h-4 shrink-0" />
                  <span>GitHub</span>
                </a>

                <a
                  href="https://instagram.com/_codencoffee_"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-white/65 hover:text-white transition-colors w-fit"
                >
                  <OfficialInstagramSvg className="w-4 h-4 shrink-0" />
                  <span>Instagram</span>
                </a>

                <a
                  id="cy-effective-orcid-url"
                  href="https://orcid.org/0009-0004-7304-700X"
                  target="orcid.widget"
                  rel="me noopener noreferrer"
                  className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-white/65 hover:text-white transition-colors w-fit"
                  aria-label="ORCID iD 0009-0004-7304-700X"
                >
                  <img
                    src="https://orcid.org/sites/default/files/images/orcid_16x16.png"
                    className="w-4 h-4 shrink-0"
                    alt="ORCID iD icon"
                  />
                  <span>ORCID iD</span>
                </a>

                <a
                  href="mailto:thekylex25@gmail.com"
                  className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-white/65 hover:text-white transition-colors w-fit"
                >
                  <OfficialEmailSvg className="w-4 h-4 shrink-0" />
                  <span>thekylex25@gmail.com</span>
                </a>
              </div>
            </div>
          </div>

          {/* Bottom Copyright Bar */}
          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/55">
            <div>
              &copy; {new Date().getFullYear()} codencoffee. All rights reserved.
            </div>
            <div className="flex items-center gap-6">
              {navItems.map((item) => (
                <button
                  key={`footer-bottom-${item.key}`}
                  type="button"
                  onClick={() => navigateTo(item.key)}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile Floating Bottom Circle Coffee Logo Menu (Below Right on Mobile) */}
      <div className="sm:hidden fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2.5">
        {/* Animated Pages Menu List */}
        <div
          aria-hidden={!mobileMenuOpen}
          className={`flex flex-col items-end gap-2 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] origin-bottom-right ${
            mobileMenuOpen
              ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 scale-75 translate-y-4 pointer-events-none'
          }`}
        >
          {navItems.map((item) => (
            <SpreadingButton
              key={`mobile-fab-${item.key}`}
              size="sm"
              active={activePage === item.key}
              onClick={() => navigateTo(item.key)}
              className="shadow-lg"
            >
              {item.label}
            </SpreadingButton>
          ))}
        </div>

        {/* Circular Coffee Logo Floating Trigger Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="Toggle pages menu"
          aria-expanded={mobileMenuOpen}
          className={`w-13 h-13 rounded-full flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer shadow-xl focus-visible:outline-none ${
            mobileMenuOpen
              ? 'bg-white text-black rotate-90 scale-105'
              : 'bg-[#0A0A0A] text-white border border-white/30 hover:bg-white hover:text-black'
          }`}
        >
          <CodeNCoffeeLogoSvg className="w-7 h-7" />
        </button>
      </div>
      <Analytics
        route={activePage === 'home' ? '/' : `/${activePage}`}
        path={activePage === 'home' ? '/' : `/${activePage}`}
      />
    </div>
  );
}
