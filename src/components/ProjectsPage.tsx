import React, { useState } from 'react';
import {
  GitHubPublicRepo,
  ProjectCategory,
  ProjectItem,
  ProjectStatus,
} from '../types';
import { SpreadingButton } from './SpreadingButton';
import { OfficialGithubSvg } from './Icons';

interface ProjectsPageProps {
  projects: ProjectItem[];
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  githubRepos: GitHubPublicRepo[];
  githubLoading: boolean;
  githubError: string | null;
}

const PROJECT_CATEGORIES: ProjectCategory[] = [
  'All',
  'Artificial Intelligence',
  'Web Development',
  'Software',
  'Automation',
  'Open Source',
  'Experiments',
];

const PROJECT_STATUSES: ProjectStatus[] = [
  'Completed',
  'In Development',
  'Experimental',
  'Concept',
  'Archived',
];

type RepoSortOrder = 'updated' | 'stars' | 'alphabetical';

const BASE_TECH_FILTERS = ['All', 'React', 'Node.js', 'Python', 'TypeScript', 'JavaScript'];

function matchesTechnology(
  techFilter: string,
  values: { name?: string; description?: string | null; language?: string | null; list?: string[] }
): boolean {
  if (techFilter === 'All') return true;
  const target = techFilter.toLowerCase();
  const listLower = (values.list || []).map((t) => t.toLowerCase());
  const haystack = [
    values.name || '',
    values.description || '',
    values.language || '',
    ...listLower,
  ]
    .join(' ')
    .toLowerCase();

  if (target === 'react') {
    return (
      listLower.some((t) => t.includes('react') || t.includes('next') || t === 'tsx' || t === 'jsx') ||
      /\breact\b|\bnextjs\b|\bnext\.js\b/.test(haystack)
    );
  }
  if (target === 'node.js') {
    return (
      listLower.some((t) => t.includes('node') || t.includes('express') || t.includes('nestjs')) ||
      /\bnode\.?js\b|\bnodejs\b|\bexpress\b/.test(haystack)
    );
  }
  if (target === 'python') {
    return (
      (values.language || '').toLowerCase() === 'python' ||
      listLower.some((t) => t.includes('python') || t.includes('django') || t.includes('flask') || t.includes('fastapi')) ||
      /\bpython\b/.test(haystack)
    );
  }
  return (
    (values.language || '').toLowerCase() === target ||
    listLower.some((t) => t === target || t.includes(target))
  );
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  projects,
  selectedProjectId,
  onSelectProject,
  githubRepos,
  githubLoading,
  githubError,
}) => {
  const [selectedCategory, setSelectedCategory] =
    useState<ProjectCategory>('All');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<
    ProjectStatus | 'All'
  >('All');
  const [selectedTechFilter, setSelectedTechFilter] = useState<string>('All');
  const [repoSort, setRepoSort] = useState<RepoSortOrder>('updated');

  // Combine core requested technology filters with detected public project/repo languages
  const techFilters = React.useMemo(() => {
    const result = [...BASE_TECH_FILTERS];
    const seen = new Set(result.map((t) => t.toLowerCase()));
    const addIfNew = (val?: string | null) => {
      const clean = (val || '').trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (lower === 'git' || lower === 'github' || seen.has(lower)) return;
      if (result.length >= 12) return;
      seen.add(lower);
      result.push(clean);
    };
    githubRepos.forEach((r) => {
      if (r.private === false && r.visibility !== 'private') {
        addIfNew(r.language);
      }
    });
    projects.forEach((p) => p.technologies.forEach((t) => addIfNew(t)));
    return result;
  }, [projects, githubRepos]);

  // Dynamically Calculated Project Statistics
  const totalProjectsCount = projects.length;
  const completedProjectsCount = projects.filter(
    (p) => p.status === 'Completed'
  ).length;
  const inDevelopmentCount = projects.filter(
    (p) => p.status === 'In Development'
  ).length;
  const openSourceCount = projects.filter(
    (p) => p.isOpenSource || p.categories.includes('Open Source')
  ).length;

  // Filtered Projects (Category + Status + Technology)
  const filteredProjects = projects.filter((project) => {
    const matchesCat =
      selectedCategory === 'All' ||
      project.categories.includes(selectedCategory);
    const matchesStatus =
      selectedStatusFilter === 'All' || project.status === selectedStatusFilter;
    const matchesTech = matchesTechnology(selectedTechFilter, {
      name: project.name,
      description: project.description,
      list: project.technologies,
    });
    return matchesCat && matchesStatus && matchesTech;
  });

  const activeDetailProject =
    projects.find((p) => p.id === selectedProjectId) ||
    filteredProjects[0] ||
    null;

  // Sorted & Technology-Filtered Public-Only GitHub Repositories (strictly !repo.private)
  const sortedPublicRepos = React.useMemo(() => {
    const publicOnly = githubRepos.filter(
      (repo) =>
        repo.private === false &&
        repo.visibility !== 'private' &&
        matchesTechnology(selectedTechFilter, {
          name: repo.name,
          description: repo.description,
          language: repo.language,
          list: repo.topics || [],
        })
    );
    return [...publicOnly].sort((a, b) => {
      if (repoSort === 'stars') {
        return (b.stargazers_count || 0) - (a.stargazers_count || 0);
      }
      if (repoSort === 'alphabetical') {
        return a.name.localeCompare(b.name);
      }
      return (
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
    });
  }, [githubRepos, repoSort, selectedTechFilter]);

  return (
    <div className="w-full space-y-14 sm:space-y-16">
      {/* 1. Projects Header (Full width, no outline box, no GitHub Token or Add Project buttons) */}
      <section
        aria-labelledby="projects-hero-title"
        className="w-full space-y-3 pb-10 border-b border-white/10"
      >
        <div className="text-xs text-white/55">Projects</div>
        <h1
          id="projects-hero-title"
          className="text-2xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight"
        >
          Things I&apos;ve Built. Ideas I&apos;m Bringing to Life.
        </h1>
        <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
          A collection of software, applications, experiments, and digital
          products I&apos;ve worked on or am currently developing.
        </p>
      </section>

      {/* 2. Project Statistics */}
      <section
        aria-labelledby="project-stats-title"
        className="w-full space-y-5 pb-10 border-b border-white/10"
      >
        <h2
          id="project-stats-title"
          className="text-lg sm:text-2xl font-bold text-white tracking-tight"
        >
          Project Statistics
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          <div className="rounded-3xl bg-[#0A0A0A] p-6 flex items-center justify-between">
            <span className="text-xs text-white/65">Total Projects</span>
            <span className="text-lg sm:text-2xl font-bold text-white">
              {totalProjectsCount}
            </span>
          </div>

          <div className="rounded-3xl bg-[#0A0A0A] p-6 flex items-center justify-between">
            <span className="text-xs text-white/65">Completed Projects</span>
            <span className="text-lg sm:text-2xl font-bold text-white">
              {completedProjectsCount}
            </span>
          </div>

          <div className="rounded-3xl bg-[#0A0A0A] p-6 flex items-center justify-between">
            <span className="text-xs text-white/65">In Development</span>
            <span className="text-lg sm:text-2xl font-bold text-white">
              {inDevelopmentCount}
            </span>
          </div>

          <div className="rounded-3xl bg-[#0A0A0A] p-6 flex items-center justify-between">
            <span className="text-xs text-white/65">Open Source Projects</span>
            <span className="text-lg sm:text-2xl font-bold text-white">
              {openSourceCount}
            </span>
          </div>
        </div>
      </section>

      {/* 3. Project Categories & Project Status */}
      <section
        aria-labelledby="project-categories-title"
        className="w-full space-y-6 pb-10 border-b border-white/10"
      >
        <div className="space-y-3">
          <h2
            id="project-categories-title"
            className="text-lg sm:text-2xl font-bold text-white tracking-tight"
          >
            Project Categories
          </h2>
          <div className="flex flex-wrap gap-2">
            {PROJECT_CATEGORIES.map((category) => (
              <SpreadingButton
                key={category}
                size="sm"
                active={selectedCategory === category}
                onClick={() => setSelectedCategory(category)}
              >
                {category}
              </SpreadingButton>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm sm:text-base font-bold text-white">
            Project Status
          </h3>
          <div className="flex flex-wrap gap-2">
            <SpreadingButton
              size="sm"
              active={selectedStatusFilter === 'All'}
              onClick={() => setSelectedStatusFilter('All')}
            >
              All
            </SpreadingButton>
            {PROJECT_STATUSES.map((status) => (
              <SpreadingButton
                key={status}
                size="sm"
                active={selectedStatusFilter === status}
                onClick={() => setSelectedStatusFilter(status)}
              >
                {status}
              </SpreadingButton>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-white">
              Filter by Technology
            </h3>
            <div className="flex items-center gap-3 text-xs text-white/55">
              <span>
                {filteredProjects.length} / {projects.length} projects
              </span>
              {(selectedCategory !== 'All' ||
                selectedStatusFilter !== 'All' ||
                selectedTechFilter !== 'All') && (
                <SpreadingButton
                  size="sm"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSelectedStatusFilter('All');
                    setSelectedTechFilter('All');
                  }}
                >
                  Reset
                </SpreadingButton>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {techFilters.map((tech) => (
              <SpreadingButton
                key={tech}
                size="sm"
                active={selectedTechFilter === tech}
                onClick={() => setSelectedTechFilter(tech)}
              >
                {tech}
              </SpreadingButton>
            ))}
          </div>
        </div>

        {/* Project Cards Grid */}
        {filteredProjects.length === 0 ? (
          <div className="rounded-3xl bg-[#0A0A0A] p-6 text-xs text-white/60">
            {githubLoading
              ? 'Loading public projects...'
              : 'No projects match the selected filter.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
            {filteredProjects.map((project) => {
              const isSelected = activeDetailProject?.id === project.id;
              return (
                <div
                  key={project.id}
                  onClick={() => onSelectProject(project.id)}
                  className={`rounded-3xl p-6 flex flex-col justify-between gap-4 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#161616]'
                      : 'bg-[#0A0A0A] hover:bg-[#121212]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-white/50">
                      <span>{project.categories.join(' · ')}</span>
                      <span>{project.status}</span>
                    </div>
                    <h3 className="text-base font-bold text-white">
                      {project.name}
                    </h3>
                    <p className="text-xs text-white/70 leading-relaxed">
                      {project.description}
                    </p>
                  </div>
                  <div className="text-[11px] text-white/50">
                    {project.technologies.join(' · ')}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Project Details */}
      {activeDetailProject && (
        <section
          aria-labelledby="project-details-heading"
          className="w-full space-y-6 pb-10 border-b border-white/10"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-white/50">Project Details</div>
              <h2
                id="project-details-heading"
                className="text-xl sm:text-2xl font-bold text-white tracking-tight"
              >
                {activeDetailProject.name}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeDetailProject.githubRepoUrl && (
                <SpreadingButton
                  size="sm"
                  href={activeDetailProject.githubRepoUrl}
                >
                  <OfficialGithubSvg className="w-4 h-4" />
                  <span>GitHub Repository</span>
                </SpreadingButton>
              )}
              {activeDetailProject.liveDemoUrl && (
                <SpreadingButton
                  size="sm"
                  href={activeDetailProject.liveDemoUrl}
                >
                  <span>Live Demo</span>
                </SpreadingButton>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full text-xs sm:text-sm">
            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">
                1. Project name
              </div>
              <p className="text-white font-semibold">
                {activeDetailProject.name}
              </p>
            </div>

            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">
                2. Project description
              </div>
              <p className="text-white/85 leading-relaxed">
                {activeDetailProject.description}
              </p>
            </div>

            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">
                3. Project objective
              </div>
              <p className="text-white/85 leading-relaxed">
                {activeDetailProject.objective}
              </p>
            </div>

            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">
                4. Problem it addresses
              </div>
              <p className="text-white/85 leading-relaxed">
                {activeDetailProject.problemAddressed}
              </p>
            </div>

            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">5. Key features</div>
              <ul className="space-y-1 text-white/85">
                {activeDetailProject.keyFeatures.map((feat, i) => (
                  <li key={i}>{feat}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">
                6. Technologies used
              </div>
              <p className="text-white/85">
                {activeDetailProject.technologies.join(' · ')}
              </p>
            </div>

            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">
                7. Screenshots and previews
              </div>
              <p className="text-white/75">
                {activeDetailProject.screenshots.length > 0
                  ? `${activeDetailProject.screenshots.length} preview(s)`
                  : activeDetailProject.githubRepoUrl}
              </p>
            </div>

            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">
                8. Development process
              </div>
              <p className="text-white/85 leading-relaxed">
                {activeDetailProject.developmentProcess}
              </p>
            </div>

            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">
                9. Challenges and solutions
              </div>
              <p className="text-white/85 leading-relaxed">
                {activeDetailProject.challengesAndSolutions}
              </p>
            </div>

            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">
                10. Current development status
              </div>
              <p className="text-white font-semibold">
                {activeDetailProject.status}
              </p>
            </div>

            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">
                11. GitHub repository
              </div>
              <p className="text-white/85 truncate">
                {activeDetailProject.githubRepoUrl}
              </p>
            </div>

            <div className="rounded-3xl bg-[#0A0A0A] p-5 space-y-1.5">
              <div className="text-[11px] text-white/50">12. Live demo</div>
              <p className="text-white/85 truncate">
                {activeDetailProject.liveDemoUrl || 'Not specified'}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 5. GitHub Repositories */}
      <section
        aria-labelledby="github-repos-heading"
        className="w-full space-y-6 pb-10 border-b border-white/10"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <h2
            id="github-repos-heading"
            className="text-lg sm:text-2xl font-bold text-white tracking-tight"
          >
            GitHub Repositories
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <SpreadingButton
              size="sm"
              active={repoSort === 'updated'}
              onClick={() => setRepoSort('updated')}
            >
              Recently Updated
            </SpreadingButton>
            <SpreadingButton
              size="sm"
              active={repoSort === 'stars'}
              onClick={() => setRepoSort('stars')}
            >
              Most Starred
            </SpreadingButton>
            <SpreadingButton
              size="sm"
              active={repoSort === 'alphabetical'}
              onClick={() => setRepoSort('alphabetical')}
            >
              Alphabetical
            </SpreadingButton>
          </div>
        </div>

        {githubError && (
          <div className="rounded-3xl bg-[#0A0A0A] p-5 text-xs text-white/80">
            {githubError}
          </div>
        )}

        {githubLoading ? (
          <div className="rounded-3xl bg-[#0A0A0A] p-6 text-xs text-white/60">
            Fetching public repositories...
          </div>
        ) : sortedPublicRepos.length === 0 ? (
          <div className="rounded-3xl bg-[#0A0A0A] p-6 text-xs text-white/60">
            No public repositories found.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
            {sortedPublicRepos.map((repo) => (
              <div
                key={repo.id}
                className="rounded-3xl bg-[#0A0A0A] p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-white/50">
                    <span>{repo.language || 'Repository'}</span>
                    <span>
                      {new Date(repo.updated_at).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white break-words">
                    {repo.name}
                  </h3>
                  <p className="text-xs text-white/70 leading-relaxed">
                    {repo.description || 'Public GitHub repository.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="text-xs text-white/65">
                    ★ {repo.stargazers_count} · ⑂ {repo.forks_count}
                  </div>
                  <SpreadingButton size="sm" href={repo.html_url}>
                    <OfficialGithubSvg className="w-4 h-4" />
                    <span>Open</span>
                  </SpreadingButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 6. More Than Just Projects. */}
      <section aria-labelledby="more-than-projects-title" className="w-full space-y-3">
        <h2
          id="more-than-projects-title"
          className="text-lg sm:text-2xl font-bold text-white tracking-tight"
        >
          More Than Just Projects.
        </h2>
        <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
          Every project represents an opportunity to experiment, solve problems,
          understand technology, and build something useful.
        </p>
      </section>
    </div>
  );
};
