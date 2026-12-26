import React, { useMemo, useState } from 'react';
import { GitHubNewsItem, GitHubPublicEvent, GitHubPublicRepo, NewsCategory } from '../types';
import { buildGitHubNewsItems } from '../services/github';

interface NewsPageProps {
  githubEvents: GitHubPublicEvent[];
  githubRepos: GitHubPublicRepo[];
  githubLoading: boolean;
  githubError: string | null;
  onRefresh: () => void;
}

const CATEGORY_FILTERS: ('All' | NewsCategory)[] = ['All', 'Created', 'Updated', 'Release', 'News'];

export const NewsPage: React.FC<NewsPageProps> = ({
  githubEvents,
  githubRepos,
  githubLoading,
  githubError,
  onRefresh,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<'All' | number>('All');
  const [selectedCategory, setSelectedCategory] = useState<'All' | NewsCategory>('All');

  const newsItems: GitHubNewsItem[] = useMemo(
    () => buildGitHubNewsItems(githubEvents, githubRepos),
    [githubEvents, githubRepos]
  );

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(newsItems.map((item) => item.year)));
    return years.sort((a, b) => b - a);
  }, [newsItems]);

  const filteredItems = useMemo(() => {
    return newsItems.filter((item) => {
      if (selectedYear !== 'All' && item.year !== selectedYear) return false;
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      return true;
    });
  }, [newsItems, selectedYear, selectedCategory]);

  const toggleItem = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      aria-label="News"
      className="relative w-full min-h-[calc(100vh-8rem)]"
    >
      {/* Full-bleed dark atmospheric grid + crosshairs matching the reference aesthetic */}
      <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none news-grid-bg">
        <div className="absolute inset-0 news-grid-lines opacity-90" />
        <div className="absolute inset-0 news-crosshair-overlay opacity-75" />
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 w-full max-w-[1380px] mx-auto px-4 sm:px-8 lg:px-12 pt-4 sm:pt-8 pb-16 sm:pb-24">
        {/* Top Title + Clean Inline Filters */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-10 sm:pb-14">
          <h1 className="text-5xl sm:text-7xl lg:text-[84px] font-bold tracking-tight leading-none text-white">
            News
          </h1>

          {/* Subtle interactive text filters for Year and Activity Type */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-7 text-xs sm:text-[13px]">
            {availableYears.length > 1 && (
              <div className="flex items-center gap-3 flex-wrap" role="group" aria-label="Filter by year">
                <button
                  type="button"
                  onClick={() => setSelectedYear('All')}
                  className={`cursor-pointer whitespace-nowrap transition-colors pb-0.5 ${
                    selectedYear === 'All'
                      ? 'text-white font-semibold border-b border-white'
                      : 'text-white/50 hover:text-white/85'
                  }`}
                >
                  All Years
                </button>
                {availableYears.map((year) => (
                  <button
                    key={year}
                    type="button"
                    onClick={() => setSelectedYear(year)}
                    className={`cursor-pointer whitespace-nowrap tabular-nums transition-colors pb-0.5 ${
                      selectedYear === year
                        ? 'text-white font-semibold border-b border-white'
                        : 'text-white/50 hover:text-white/85'
                    }`}
                  >
                    {year}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-3 flex-wrap" role="group" aria-label="Filter by category">
              {CATEGORY_FILTERS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`cursor-pointer whitespace-nowrap transition-colors pb-0.5 ${
                    selectedCategory === cat
                      ? 'text-white font-semibold border-b border-white'
                      : 'text-white/50 hover:text-white/85'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Loading State */}
        {githubLoading && newsItems.length === 0 && (
          <div className="border-t border-white/25 py-12 space-y-6">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="border-b border-white/15 pb-8 space-y-3 animate-pulse">
                <div className="h-3.5 w-44 bg-white/15" />
                <div className="h-6 w-2/3 bg-white/10" />
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {!githubLoading && githubError && newsItems.length === 0 && (
          <div className="border-t border-b border-white/25 py-12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm sm:text-base text-white">Unable to load GitHub updates right now.</p>
              <p className="text-xs text-white/60">{githubError}</p>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="px-4 py-2 border border-white/35 text-xs sm:text-sm text-white hover:bg-white hover:text-black transition-colors cursor-pointer w-fit whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Empty State */}
        {!githubLoading && !githubError && filteredItems.length === 0 && (
          <div className="border-t border-b border-white/25 py-14 text-sm text-white/65">
            No public repository updates found for the selected filter.
          </div>
        )}

        {/* Hairline-Divided Expandable News List (Matches Reference Screenshots 1 & 2) */}
        {filteredItems.length > 0 && (
          <div className="border-t border-white/40">
            {filteredItems.map((item) => {
              const isExpanded = expandedId === item.id;
              return (
                <article
                  key={item.id}
                  className={`transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isExpanded
                      ? 'bg-white/[0.11] backdrop-blur-md border border-white/30 my-px'
                      : 'border-b border-white/30 hover:bg-white/[0.03]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    aria-expanded={isExpanded}
                    className="w-full text-left px-3 sm:px-5 py-7 sm:py-9 flex items-start sm:items-center justify-between gap-6 cursor-pointer focus-visible:outline-none focus-visible:bg-white/[0.06]"
                  >
                    <div className="space-y-2.5 sm:space-y-3 min-w-0 flex-1">
                      <div className="flex items-center gap-4 text-xs sm:text-sm text-white/85 tabular-nums flex-wrap">
                        <time dateTime={item.date} className="tracking-wider">
                          {item.displayDate}
                        </time>
                        <span className="text-white/75 tracking-wide">
                          [&nbsp;&nbsp;{item.category}&nbsp;&nbsp;]
                        </span>
                      </div>
                      <h2 className="text-base sm:text-xl font-normal text-white leading-snug break-words">
                        {item.title}
                      </h2>
                    </div>

                    {/* Crisp thin + / - expand indicator */}
                    <span
                      aria-hidden="true"
                      className="relative w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center shrink-0 text-white/85 mt-1 sm:mt-0"
                    >
                      <span className="block w-4 h-px bg-current transition-transform duration-200" />
                      <span
                        className={`block w-px h-4 bg-current absolute transition-all duration-200 ${
                          isExpanded ? 'scale-y-0 opacity-0' : 'scale-y-100 opacity-100'
                        }`}
                      />
                    </span>
                  </button>

                  {/* Expanded Full Description (Right-shifted editorial column matching Image 2) */}
                  {isExpanded && (
                    <div className="px-3 sm:px-5 pb-10 sm:pb-14 pt-2 sm:pt-4">
                      <div className="md:pl-[30%] max-w-4xl space-y-5 text-sm sm:text-[15px] text-white/90 leading-relaxed">
                        {item.paragraphs.map((paragraph, idx) => (
                          <p key={`${item.id}-p-${idx}`} className="break-words">
                            {paragraph}
                          </p>
                        ))}

                        <div className="pt-4 space-y-1.5 text-xs sm:text-[13px] text-white/65 border-t border-white/15">
                          {item.metaLines.map((line, idx) => (
                            <div key={`${item.id}-m-${idx}`}>{line}</div>
                          ))}
                        </div>

                        <div className="pt-2">
                          <a
                            href={item.eventUrl || item.repoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 text-xs sm:text-sm text-white hover:text-white/75 underline underline-offset-4 transition-colors"
                          >
                            <span>View on GitHub</span>
                            <span aria-hidden="true">&#8599;</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
