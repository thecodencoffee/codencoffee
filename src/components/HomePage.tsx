import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  ExploringEntry,
  GitHubPublicRepo,
  GitHubUserProfile,
  PageKey,
  ProjectItem,
} from '../types';
import {
  CoffeeCup3D,
  TimelineStatePayload,
  getHomeRunwayHeightVh,
  mapRawScrollToStory,
} from './CoffeeCup3D';
import { ActiveCardThumbState, HeroMatrixBackground } from './HeroMatrixBackground';
import { CodeTypingPreview } from './CodeTypingPreview';

interface HomePageProps {
  onNavigate: (page: PageKey) => void;
  onOpenProjectDetail: (projectId: string) => void;
  onNavThemeChange?: (theme: 'dark' | 'light') => void;
  projects: ProjectItem[];
  githubProfile: GitHubUserProfile | null;
  githubRepos: GitHubPublicRepo[];
  totalStars: number;
  githubLoading: boolean;
  exploringEntries: ExploringEntry[];
}

export const HomePage: React.FC<HomePageProps> = ({
  onOpenProjectDetail,
  onNavThemeChange,
  projects,
  githubProfile,
  githubRepos,
  totalStars,
  githubLoading,
}) => {
  const stageRef = useRef<HTMLElement | null>(null);
  const scrollProgressRef = useRef<number>(0);
  const stageOverlayRef = useRef<HTMLDivElement | null>(null);
  const backdropFadeRef = useRef<HTMLDivElement | null>(null);
  const heroBgRef = useRef<HTMLDivElement | null>(null);
  const heroGlitchRef = useRef<number>(1);
  const heroPalettePhaseRef = useRef<number>(0);
  const worksIntroRef = useRef<number>(0);
  const activeCardThumbRef = useRef<ActiveCardThumbState>({
    canvas: null,
    blend: 0,
    key: '',
    isDarkCard: false,
  });

  // Light rising curtain & dark curved grid backgrounds
  const whiteCurtainRef = useRef<HTMLDivElement | null>(null);
  const darkGridRef = useRef<HTMLDivElement | null>(null);

  // Left vertical scroll ruler
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const rulerLabelRef = useRef<HTMLDivElement | null>(null);
  const rulerDotRef = useRef<HTMLDivElement | null>(null);

  // Featured Projects bottom-left caption overlay + hit target
  const captionBoxRef = useRef<HTMLDivElement | null>(null);
  const captionMetaRef = useRef<HTMLDivElement | null>(null);
  const captionTitleRef = useRef<HTMLHeadingElement | null>(null);
  const captionDescRef = useRef<HTMLParagraphElement | null>(null);
  const captionTagsRef = useRef<HTMLDivElement | null>(null);
  const hitTargetRef = useRef<HTMLButtonElement | null>(null);
  const activeCardIdxRef = useRef<number>(-1);
  const lastCaptionIdxRef = useRef<number>(-1);

  // Light phase overlays (Image 2: About Me, Images 3-4: GitHub Overview)
  const aboutOverlayRef = useRef<HTMLDivElement | null>(null);
  const githubOverlayRef = useRef<HTMLDivElement | null>(null);

  // Dark curved-grid GitHub repo showcase right-side text column (exact match to reference screenshot 3)
  const repoInfoRef = useRef<HTMLDivElement | null>(null);
  const repoBadgeRef = useRef<HTMLDivElement | null>(null);
  const repoNameRef = useRef<HTMLHeadingElement | null>(null);
  const repoDescRef = useRef<HTMLParagraphElement | null>(null);
  const repoMetaRef = useRef<HTMLDivElement | null>(null);
  const repoLinkRef = useRef<HTMLAnchorElement | null>(null);
  const repoHitLinkRef = useRef<HTMLAnchorElement | null>(null);
  const lastRepoIdxRef = useRef<number>(-1);

  const lastThemeRef = useRef<'dark' | 'light'>('dark');

  const featuredProjects = useMemo(() => projects.slice(0, 4), [projects]);

  // Every single public GitHub repository sorted newest updated first
  const allPublicRepos = useMemo(
    () =>
      [...githubRepos]
        .filter((r) => r.private === false && r.visibility !== 'private')
        .sort(
          (a, b) =>
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        ),
    [githubRepos]
  );

  // Exact per-repo runway height (~185vh per card) so every repo scrolls slowly at 1:1 user wheel speed
  const runwayHeightVh = useMemo(
    () => getHomeRunwayHeightVh(allPublicRepos.length),
    [allPublicRepos.length]
  );

  const handleTimelineChange = useCallback(
    (state: TimelineStatePayload) => {
      // 1. Dynamic navbar light/dark theme swap
      if (state.theme !== lastThemeRef.current) {
        lastThemeRef.current = state.theme;
        if (onNavThemeChange) {
          onNavThemeChange(state.theme);
        }
      }

      // 2. Left scroll ruler label
      if (rulerLabelRef.current && rulerLabelRef.current.textContent !== state.sectionLabel) {
        rulerLabelRef.current.textContent = state.sectionLabel;
      }

      // 3. Featured Projects bottom-left caption overlay
      activeCardIdxRef.current = state.featuredIdx;
      if (hitTargetRef.current) {
        hitTargetRef.current.style.pointerEvents =
          state.featuredClickable && state.featuredIdx >= 0 ? 'auto' : 'none';
      }
      const box = captionBoxRef.current;
      if (box) {
        if (
          state.featuredIdx < 0 ||
          state.featuredIdx >= featuredProjects.length ||
          state.featuredAlpha <= 0.01
        ) {
          box.style.opacity = '0';
          box.style.transform = 'translate3d(0, 12px, 0)';
        } else {
          if (lastCaptionIdxRef.current !== state.featuredIdx) {
            lastCaptionIdxRef.current = state.featuredIdx;
            const proj = featuredProjects[state.featuredIdx];
            if (captionMetaRef.current) {
              captionMetaRef.current.textContent = `${String(
                state.featuredIdx + 1
              ).padStart(2, '0')}  ·  ${proj.categories[0] || 'Software'}  ·  ${
                proj.status
              }`;
            }
            if (captionTitleRef.current) {
              captionTitleRef.current.textContent = proj.name;
            }
            if (captionDescRef.current) {
              captionDescRef.current.textContent = proj.description;
            }
            if (captionTagsRef.current) {
              const tags = proj.technologies.slice(0, 4);
              captionTagsRef.current.innerHTML = '';
              tags.forEach((tag) => {
                const span = document.createElement('span');
                span.className =
                  'inline-block border border-white/30 bg-black/55 px-2.5 py-0.5 text-[11px] text-white/85 rounded-sm';
                span.textContent = tag;
                captionTagsRef.current!.appendChild(span);
              });
            }
          }
          box.style.opacity = state.featuredAlpha.toFixed(3);
          const lift = (1 - state.featuredAlpha) * 14;
          box.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0)`;
        }
      }

      // 4. Right-side GitHub Repository Info Column (Image 6)
      const rBox = repoInfoRef.current;
      if (rBox) {
        if (
          state.repoIdx < 0 ||
          state.repoIdx >= allPublicRepos.length ||
          state.repoAlpha <= 0.01
        ) {
          rBox.style.opacity = '0';
          rBox.style.pointerEvents = 'none';
          rBox.style.transform = 'translate3d(18px, -50%, 0)';
          if (repoHitLinkRef.current) {
            repoHitLinkRef.current.style.pointerEvents = 'none';
          }
        } else {
          if (lastRepoIdxRef.current !== state.repoIdx) {
            lastRepoIdxRef.current = state.repoIdx;
            const repo = allPublicRepos[state.repoIdx];
            if (repoBadgeRef.current) {
              repoBadgeRef.current.textContent = (repo.language || 'GITHUB').toUpperCase();
            }
            if (repoNameRef.current) {
              repoNameRef.current.textContent = repo.name;
            }
            if (repoDescRef.current) {
              repoDescRef.current.textContent =
                repo.description ||
                'Open-source public repository built and maintained by thecodencoffee on GitHub.';
            }
            if (repoMetaRef.current) {
              repoMetaRef.current.textContent = `thecodencoffee/${repo.name} — ${
                repo.language || 'Source Code'
              } repository with ${repo.stargazers_count} star${
                repo.stargazers_count === 1 ? '' : 's'
              }. Last updated ${new Date(repo.updated_at).toLocaleDateString()}.`;
            }
            if (repoLinkRef.current) {
              repoLinkRef.current.href = repo.html_url;
            }
            if (repoHitLinkRef.current) {
              repoHitLinkRef.current.href = repo.html_url;
              repoHitLinkRef.current.setAttribute('aria-label', `Open ${repo.name} on GitHub`);
            }
          }
          rBox.style.opacity = state.repoAlpha.toFixed(3);
          rBox.style.pointerEvents = state.repoClickable ? 'auto' : 'none';
          const shiftY = (1 - state.repoAlpha) * 16;
          rBox.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;
          if (repoHitLinkRef.current) {
            repoHitLinkRef.current.style.pointerEvents = state.repoClickable ? 'auto' : 'none';
          }
        }
      }
    },
    [featuredProjects, allPublicRepos, onNavThemeChange]
  );

  // Reset navbar back to dark when leaving HomePage
  useEffect(() => {
    return () => {
      if (onNavThemeChange) {
        onNavThemeChange('dark');
      }
    };
  }, [onNavThemeChange]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let smoothRawP = 0;
    let lastBlurStep = -1;

    const smoothstep = (x: number, e0: number, e1: number) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    const repoCount = allPublicRepos.length;

    const updateScrollChoreography = () => {
      if (document.hidden) {
        rafId = requestAnimationFrame(updateScrollChoreography);
        return;
      }
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const stage = stageRef.current;
      const overlay = stageOverlayRef.current;

      if (stage && overlay) {
        const rect = stage.getBoundingClientRect();
        const vh = Math.max(1, window.innerHeight);
        const maxScroll = Math.max(1, rect.height - vh);
        const rawP = Math.max(0, Math.min(1, -rect.top / maxScroll));

        // Feed exact raw scroll to CoffeeCup3D (matched lambda=14 damping)
        scrollProgressRef.current = rawP;
        smoothRawP = smoothRawP + (rawP - smoothRawP) * (1 - Math.exp(-14.0 * dt));
        const p = mapRawScrollToStory(smoothRawP, repoCount);

        // Completely hide fixed overlay right after the last repo card so Footer shows cleanly
        const runwayDone = rawP >= 0.998;
        if (runwayDone) {
          overlay.style.visibility = 'hidden';
          overlay.style.opacity = '0';
          if (onNavThemeChange && lastThemeRef.current !== 'dark') {
            lastThemeRef.current = 'dark';
            onNavThemeChange('dark');
          }
        } else {
          overlay.style.visibility = 'visible';
          const exitFade = 1 - smoothstep(p, 0.955, 0.996);
          overlay.style.opacity = exitFade.toFixed(3);
        }

        // Enable full-intensity mood-cycling mosaic STRICTLY on the top Home hero
        const topHeroActive = 1 - smoothstep(p, 0.022, 0.052);
        heroGlitchRef.current = topHeroActive;

        // Dedicated WORKS halftone intro beat (strictly Home page, right before Featured Projects cards!)
        // Wordmark & real chromatic glass refraction are rendered pixel-locked inside CoffeeCup3D WebGL
        const worksIn = smoothstep(p, 0.032, 0.068);
        const worksOut = smoothstep(p, 0.118, 0.152);
        worksIntroRef.current = worksIn * (1 - worksOut);

        // Keep animated concave mosaic grid visible behind HOME + WORKS + zoom beat, pause under the light curtain, and bring it back behind REPOS
        if (heroBgRef.current) {
          const heroEarly = 1 - smoothstep(p, 0.345, 0.382);
          const heroLate = smoothstep(p, 0.56, 0.62) * (1 - smoothstep(p, 0.96, 0.996));
          heroBgRef.current.style.opacity = Math.max(heroEarly, heroLate).toFixed(3);
        }

        // Ultra-subtle vignette tint behind Featured Projects curved carousel so animated mosaic grid shines clearly
        if (backdropFadeRef.current) {
          const enterTint = smoothstep(p, 0.115, 0.155);
          const leaveTint = 1 - smoothstep(p, 0.265, 0.285);
          backdropFadeRef.current.style.opacity = (enterTint * leaveTint * 0.18).toFixed(3);
        }

        // Rising Curved White Sheet Curtain (rises right after last card fades + zoom out + slight zoom in!)
        if (whiteCurtainRef.current) {
          const rise = smoothstep(p, 0.335, 0.372);
          const fadeOut = 1 - smoothstep(p, 0.57, 0.625);
          if (rise <= 0.001 || fadeOut <= 0.001) {
            whiteCurtainRef.current.style.opacity = '0';
            whiteCurtainRef.current.style.transform = 'translate3d(0, 106%, 0)';
          } else {
            const ty = (1 - rise) * 106;
            whiteCurtainRef.current.style.opacity = fadeOut.toFixed(3);
            whiteCurtainRef.current.style.transform = `translate3d(0, ${ty.toFixed(2)}%, 0)`;
          }
        }

        // ABOUT ME Left-Side English Block
        if (aboutOverlayRef.current) {
          const aboutIn = smoothstep(p, 0.365, 0.392);
          const aboutOut = 1 - smoothstep(p, 0.425, 0.450);
          const aboutAlpha = aboutIn * aboutOut;
          aboutOverlayRef.current.style.opacity = aboutAlpha.toFixed(3);
          const shiftY = (1 - aboutIn) * 24 - (1 - aboutOut) * 18;
          aboutOverlayRef.current.style.transform = `translate3d(0, calc(-50% + ${shiftY.toFixed(
            1
          )}px), 0)`;
        }

        // GITHUB OVERVIEW (Giant Outline + Right-Side Live GitHub Stats, blurring into Chromatic Warp Portal)
        if (githubOverlayRef.current) {
          const ghIn = smoothstep(p, 0.442, 0.470);
          const ghBlur = smoothstep(p, 0.495, 0.545);
          const ghOut = 1 - smoothstep(p, 0.520, 0.565);
          const ghAlpha = ghIn * ghOut;
          githubOverlayRef.current.style.opacity = ghAlpha.toFixed(3);
          const blurStep = Math.round(ghBlur * 4);
          if (blurStep !== lastBlurStep) {
            lastBlurStep = blurStep;
            githubOverlayRef.current.style.filter =
              blurStep > 0 ? `blur(${blurStep}px)` : 'none';
          }
        }

        // Dark Curved Perspective Grid World Behind Breathing Gap & All Public GitHub Repos
        if (darkGridRef.current) {
          const dgIn = smoothstep(p, 0.58, 0.64);
          const dgOut = 1 - smoothstep(p, 0.96, 0.996);
          darkGridRef.current.style.opacity = (dgIn * dgOut).toFixed(3);
        }

        // Left-edge vertical scroll ruler color & indicator position
        if (rulerRef.current && rulerDotRef.current) {
          const isLight = p >= 0.362 && p < 0.555;
          rulerRef.current.style.color = isLight
            ? 'rgba(15, 20, 26, 0.72)'
            : 'rgba(255, 255, 255, 0.62)';
          rulerDotRef.current.style.top = `${(p * 100).toFixed(2)}%`;
          rulerDotRef.current.style.backgroundColor = isLight ? '#111111' : '#FFFFFF';
        }
      }

      rafId = requestAnimationFrame(updateScrollChoreography);
    };

    rafId = requestAnimationFrame(updateScrollChoreography);
    return () => cancelAnimationFrame(rafId);
  }, [onNavThemeChange, allPublicRepos.length]);

  const publicRepoCount = githubProfile?.public_repos ?? allPublicRepos.length;
  const followersCount = githubProfile?.followers ?? 0;

  return (
    <div className="w-full">
      {/* Full-Experience Scroll Runway terminating seamlessly into Global Footer */}
      <section
        ref={stageRef}
        aria-label="codencoffee"
        style={{ height: `${runwayHeightVh}vh` }}
        className="relative z-30 pointer-events-none w-full"
      >
        <div
          ref={stageOverlayRef}
          className="pointer-events-none fixed inset-0 z-30"
        >
          {/* Layer 0: Animated Concave Curved Mosaic Grid Background (live 3-mood cycle synced with cup & WORKS) */}
          <HeroMatrixBackground
            wrapperRef={heroBgRef}
            heroGlitchRef={heroGlitchRef}
            heroPalettePhaseRef={heroPalettePhaseRef}
            worksIntroRef={worksIntroRef}
            activeCardThumbRef={activeCardThumbRef}
          />

          <h1 className="sr-only">codencoffee</h1>

          {/* Layer A: Subtle dark tint behind curved Featured Projects carousel */}
          <div
            ref={backdropFadeRef}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-[#020202] opacity-0"
          />

          {/* Layer B: Rising Curved White Sheet Curtain (Image 1 → Images 2, 3, 4) */}
          <div
            ref={whiteCurtainRef}
            aria-hidden="true"
            style={{ transform: 'translate3d(0, 106%, 0)', opacity: 0 }}
            className="pointer-events-none fixed inset-x-0 -top-10 bottom-0 light-grid-bg overflow-hidden will-change-transform rounded-t-[48%_28px] sm:rounded-t-[50%_38px] shadow-[0_-24px_80px_rgba(255,255,255,0.22)]"
          >
            <div className="w-full h-full light-crosshair-overlay opacity-80" />
          </div>

          {/* Layer C: Subtle Grid & Crosshair Overlay over Animated Mosaic Background for Public GitHub Repos */}
          <div
            ref={darkGridRef}
            aria-hidden="true"
            style={{ opacity: 0 }}
            className="pointer-events-none fixed inset-0 bg-transparent overflow-hidden"
          >
            <div className="dark-grid-plane opacity-15" />
            <div className="w-full h-full dark-crosshair-overlay opacity-25" />
          </div>

          {/* Layer D: Unified WebGL 3D Scene (Glossy Cup + Curved Carousel + Hollow White Cup + Rainbow Left Edge + ALL GitHub Repo Cards) */}
          <CoffeeCup3D
            scrollProgressRef={scrollProgressRef}
            projects={featuredProjects}
            repos={allPublicRepos}
            onTimelineChange={handleTimelineChange}
            heroPalettePhaseRef={heroPalettePhaseRef}
            activeCardThumbRef={activeCardThumbRef}
          />

          {/* Left-Edge Minimal Scroll Ruler (Matches Reference Screenshots 1-6) */}
          <div
            ref={rulerRef}
            aria-hidden="true"
            className="hidden sm:flex pointer-events-none fixed left-4 lg:left-6 top-1/2 -translate-y-1/2 h-[42vh] flex-col justify-between items-start z-40 transition-colors duration-300 text-white/60"
          >
            <div className="relative h-full w-3 border-l border-current/25 flex flex-col justify-between">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div
                  key={idx}
                  className={idx % 2 === 0 ? 'w-3 h-px bg-current/45' : 'w-1.5 h-px bg-current/25'}
                />
              ))}
              <div
                ref={rulerDotRef}
                className="absolute -left-[2.5px] top-0 w-[5px] h-[5px] rounded-full bg-white transition-colors duration-300"
              />
            </div>
            <div
              ref={rulerLabelRef}
              className="absolute left-5 top-1/2 -translate-y-1/2 text-[10px] tracking-[0.2em] font-semibold uppercase whitespace-nowrap"
            >
              HOME
            </div>
          </div>

          {/* Featured Projects Center Hit-Target */}
          <button
            ref={hitTargetRef}
            type="button"
            aria-label="Open featured project details"
            onClick={() => {
              const idx = activeCardIdxRef.current;
              if (idx >= 0 && idx < featuredProjects.length) {
                onOpenProjectDetail(featuredProjects[idx].id);
              }
            }}
            className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[60vw] max-w-[680px] h-[44vh] max-h-[400px] bg-transparent cursor-pointer focus-visible:outline-none z-40"
          />

          {/* Featured Projects Bottom-Left Editorial Caption */}
          <div
            ref={captionBoxRef}
            style={{ opacity: 0 }}
            className="pointer-events-none fixed left-6 sm:left-14 lg:left-20 bottom-7 sm:bottom-11 lg:bottom-14 z-40 max-w-md sm:max-w-lg space-y-2 will-change-transform"
          >
            <div
              ref={captionMetaRef}
              className="text-[11px] sm:text-xs text-white/60 tracking-wide"
            />
            <h3
              ref={captionTitleRef}
              className="text-2xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight leading-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)]"
            />
            <p
              ref={captionDescRef}
              className="text-xs sm:text-sm text-white/75 line-clamp-2 leading-relaxed drop-shadow-[0_2px_16px_rgba(0,0,0,0.9)]"
            />
            <div
              ref={captionTagsRef}
              className="flex flex-wrap items-center gap-1.5 pt-1"
            />
          </div>

          {/* Image 2: ABOUT ME (English, Left-Side High-Contrast Black Highlight Blocks over Light Grid) */}
          <div
            ref={aboutOverlayRef}
            style={{ opacity: 0, transform: 'translate3d(0, -50%, 0)' }}
            className="pointer-events-none fixed left-6 sm:left-16 lg:left-24 top-[52%] z-40 max-w-sm sm:max-w-xl space-y-5 will-change-transform"
          >
            <div className="space-y-1.5 text-left">
              <div className="inline-block bg-[#0a0b0d] text-white px-3 py-1 text-lg sm:text-2xl lg:text-3xl font-bold tracking-tight leading-snug">
                I&apos;m an independent
              </div>
              <br />
              <div className="inline-block bg-[#0a0b0d] text-white px-3 py-1 text-lg sm:text-2xl lg:text-3xl font-bold tracking-tight leading-snug">
                developer building AI
              </div>
              <br />
              <div className="inline-block bg-[#0a0b0d] text-white px-3 py-1 text-lg sm:text-2xl lg:text-3xl font-bold tracking-tight leading-snug">
                &amp; digital experiences.
              </div>
            </div>
            <p className="text-[11px] sm:text-xs text-[#262b33]/75 max-w-xs sm:max-w-sm leading-relaxed text-left">
              Exploring Artificial Intelligence, software engineering, automation
              systems, and modern web interfaces built from curiosity.
            </p>
          </div>

          {/* Images 3 & 4: GITHUB OVERVIEW (Hollow Giant Outline Title + Live Right-Side GitHub Stats) */}
          <div
            ref={githubOverlayRef}
            style={{ opacity: 0 }}
            className="pointer-events-none fixed inset-0 z-40"
          >
            {/* Top-Left Giant Hollow Outlined Title (matches VISION in Image 3) */}
            <div className="fixed left-6 sm:left-16 lg:left-24 top-20 sm:top-24 text-left">
              <h2 className="outline-display-text text-5xl sm:text-7xl lg:text-8xl font-bold tracking-tight leading-none select-none">
                GITHUB
              </h2>
              <div className="outline-display-text text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight select-none mt-1">
                OVERVIEW
              </div>
            </div>

            {/* Bottom-Left Subtle Caption */}
            <p className="hidden sm:block fixed left-16 lg:left-24 bottom-12 text-xs text-[#262b33]/70 max-w-xs leading-relaxed text-left">
              Live GitHub activity, public repositories, and open-source work
              from {githubProfile?.login || 'thecodencoffee'}.
            </p>

            {/* Right-Side Live GitHub Stats in High-Contrast Black Highlight Blocks */}
            <div className="fixed right-6 sm:right-14 lg:right-24 top-1/2 -translate-y-1/2 flex flex-col items-end gap-2 text-right">
              <div className="inline-block bg-[#0a0b0d] text-white px-3.5 py-1.5 text-base sm:text-xl lg:text-2xl font-bold tracking-tight">
                {githubProfile?.login || 'thecodencoffee'}
              </div>
              <div className="inline-block bg-[#0a0b0d] text-white px-3.5 py-1.5 text-sm sm:text-lg lg:text-xl font-bold tracking-tight">
                {githubLoading ? '...' : `${publicRepoCount} Public Repos`}
              </div>
              <div className="inline-block bg-[#0a0b0d] text-white px-3.5 py-1.5 text-sm sm:text-lg lg:text-xl font-bold tracking-tight">
                {githubLoading ? '...' : `${followersCount} Followers`}
              </div>
              <div className="inline-block bg-[#0a0b0d] text-white px-3.5 py-1.5 text-sm sm:text-lg lg:text-xl font-bold tracking-tight">
                {githubLoading ? '...' : `★ ${totalStars} Total Stars`}
              </div>
            </div>
          </div>

          {/* Screenshot 3: Left-Side Clickable Repo Hit-Target (opens real GitHub repo URL) */}
          <a
            ref={repoHitLinkRef}
            href="https://github.com/thecodencoffee"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open GitHub repository"
            className="pointer-events-none fixed left-[2%] top-1/2 -translate-y-1/2 w-[58vw] max-w-[780px] h-[72vh] bg-transparent cursor-pointer z-40"
          />

          {/* Right-Side Editorial GitHub Repository Column (strictly left of upcoming card — ZERO overlap!) */}
          <div
            ref={repoInfoRef}
            style={{ opacity: 0, transform: 'translate3d(0, 16px, 0)' }}
            className="pointer-events-none fixed inset-x-6 bottom-8 top-auto sm:inset-x-auto sm:left-[60%] sm:right-[15.5%] sm:top-0 sm:bottom-0 z-40 flex flex-col justify-end sm:justify-between sm:pt-[25vh] sm:pb-[13vh] will-change-transform"
          >
            {/* Top Stacked Emblem Badge aligned cleanly inside the safe column (never touches upcoming right card!) */}
            <div className="hidden sm:flex flex-col items-start text-left drop-shadow-[0_2px_18px_rgba(0,0,0,0.85)]">
              <span className="text-[11px] tracking-[0.22em] font-semibold uppercase text-white/90 leading-none">
                PUBLIC REPO
              </span>
              <div
                ref={repoBadgeRef}
                className="mt-1.5 text-2xl lg:text-3xl font-black tracking-tight uppercase text-white leading-none"
              >
                GITHUB
              </div>
            </div>

            {/* Middle Title & Clean Readable Description */}
            <div className="space-y-3 sm:space-y-4 text-left max-w-sm lg:max-w-md drop-shadow-[0_2px_18px_rgba(0,0,0,0.85)]">
              <h3
                ref={repoNameRef}
                className="text-2xl sm:text-3xl lg:text-[30px] xl:text-[34px] font-normal text-white tracking-tight leading-snug break-words"
              />
              <p
                ref={repoDescRef}
                className="text-xs sm:text-[13px] lg:text-[14px] text-white/90 leading-[1.72] line-clamp-4"
              />
            </div>

            {/* Lower Muted Secondary Metadata Block + Clean Link */}
            <div className="mt-4 sm:mt-0 space-y-2.5 text-left max-w-xs drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]">
              <div
                ref={repoMetaRef}
                className="text-[10px] sm:text-[11px] text-white/60 leading-[1.62]"
              />
              <a
                ref={repoLinkRef}
                href="https://github.com/thecodencoffee"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-medium text-white hover:text-white/80 border-b border-white/40 hover:border-white pb-0.5 transition-colors"
              >
                <span>View Repository</span>
                <span aria-hidden="true">&rarr;</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Dark-Theme Code Typing Preview Box (below scroll runway — preserves all existing visuals untouched) */}
      <CodeTypingPreview />
    </div>
  );
};
