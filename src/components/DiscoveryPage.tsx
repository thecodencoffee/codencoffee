import React, { useState } from 'react';
import { ExploringEntry, ProjectStatus } from '../types';
import { SpreadingButton } from './SpreadingButton';
import { OfficialGithubSvg, OfficialInstagramSvg } from './Icons';

interface DiscoveryPageProps {
  exploringEntries: ExploringEntry[];
  onUpdateExploring: (entry: ExploringEntry) => void;
}

const AREAS_OF_INTEREST = [
  {
    title: 'Artificial Intelligence',
    description:
      'Exploring large language models, multimodal AI, AI agents, model infrastructure, and intelligent software.',
  },
  {
    title: 'Software Engineering',
    description:
      'Understanding software architecture, backend systems, application development, databases, and scalable infrastructure.',
  },
  {
    title: 'Automation & Agents',
    description:
      'Exploring workflow automation, intelligent agents, API integrations, and automated systems.',
  },
  {
    title: 'UI/UX & Design',
    description:
      'Exploring modern interfaces, design systems, typography, animations, and interaction design.',
  },
  {
    title: 'Open Source',
    description:
      'Discovering open-source projects, developer tools, libraries, frameworks, and community-driven software.',
  },
];

const TECHNOLOGY_STACK = [
  {
    category: 'Programming Languages',
    items: ['Python', 'JavaScript', 'TypeScript'],
  },
  {
    category: 'Frontend',
    items: ['HTML', 'CSS', 'React', 'Next.js'],
  },
  {
    category: 'Backend',
    items: ['Node.js', 'Supabase'],
  },
  {
    category: 'Artificial Intelligence',
    items: ['Gemini', 'NVIDIA NIM', 'LLM APIs'],
  },
  {
    category: 'Development Tools',
    items: ['Git', 'GitHub', 'VS Code'],
  },
  {
    category: 'Design',
    items: ['Figma'],
  },
];

const EXPERIMENT_CATEGORIES = [
  'AI Experiments',
  'API Experiments',
  'UI Experiments',
  'Automation Experiments',
  'Software Prototypes',
];

const RESEARCH_TOPICS = [
  'LLM architecture and inference.',
  'AI model integration.',
  'Real-time communication infrastructure.',
  'Database architecture.',
  'WebRTC and communication protocols.',
  'Open-source AI infrastructure.',
  'Modern software development practices.',
];

const STATUS_OPTIONS: ProjectStatus[] = [
  'In Development',
  'Experimental',
  'Concept',
  'Completed',
  'Archived',
];

export const DiscoveryPage: React.FC<DiscoveryPageProps> = ({
  exploringEntries,
  onUpdateExploring,
}) => {
  const [selectedTechCategory, setSelectedTechCategory] =
    useState<string>('All');
  const [selectedExperimentCategory, setSelectedExperimentCategory] =
    useState<string>('All');

  const visibleTechCards =
    selectedTechCategory === 'All'
      ? TECHNOLOGY_STACK
      : TECHNOLOGY_STACK.filter((c) => c.category === selectedTechCategory);

  const visibleExperiments =
    selectedExperimentCategory === 'All'
      ? EXPERIMENT_CATEGORIES
      : EXPERIMENT_CATEGORIES.filter((c) => c === selectedExperimentCategory);

  const cycleEntryStatus = (entry: ExploringEntry) => {
    const idx = STATUS_OPTIONS.indexOf(entry.status);
    const nextStatus = STATUS_OPTIONS[(idx + 1) % STATUS_OPTIONS.length];
    onUpdateExploring({ ...entry, status: nextStatus });
  };

  return (
    <div className="w-full space-y-14 sm:space-y-16">
      {/* 1. Discovery Header */}
      <section
        aria-labelledby="discovery-hero-title"
        className="w-full space-y-3 pb-10 border-b border-white/10"
      >
        <div className="text-xs text-white/55">Discovery</div>
        <h1
          id="discovery-hero-title"
          className="text-2xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight"
        >
          Exploring Beyond the Code.
        </h1>
        <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
          A space dedicated to technologies, ideas, experiments, tools, and
          concepts that inspire my development journey.
        </p>
      </section>

      {/* 2. Areas of Interest */}
      <section
        aria-labelledby="areas-of-interest-title"
        className="w-full space-y-5 pb-10 border-b border-white/10"
      >
        <h2
          id="areas-of-interest-title"
          className="text-lg sm:text-2xl font-bold text-white tracking-tight"
        >
          Areas of Interest
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 w-full">
          {AREAS_OF_INTEREST.map((area) => (
            <div
              key={area.title}
              className="rounded-3xl bg-[#0A0A0A] p-6 space-y-2.5"
            >
              <h3 className="text-sm sm:text-base font-bold text-white">
                {area.title}
              </h3>
              <p className="text-xs text-white/70 leading-relaxed">
                {area.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Technology Stack */}
      <section
        aria-labelledby="tech-stack-title"
        className="w-full space-y-5 pb-10 border-b border-white/10"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <h2
            id="tech-stack-title"
            className="text-lg sm:text-2xl font-bold text-white tracking-tight"
          >
            Technology Stack
          </h2>

          <div className="flex flex-wrap gap-2">
            <SpreadingButton
              size="sm"
              active={selectedTechCategory === 'All'}
              onClick={() => setSelectedTechCategory('All')}
            >
              All
            </SpreadingButton>
            {TECHNOLOGY_STACK.map((group) => (
              <SpreadingButton
                key={group.category}
                size="sm"
                active={selectedTechCategory === group.category}
                onClick={() => setSelectedTechCategory(group.category)}
              >
                {group.category}
              </SpreadingButton>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 w-full">
          {visibleTechCards.map((group) => (
            <div
              key={group.category}
              onClick={() =>
                setSelectedTechCategory(
                  selectedTechCategory === group.category
                    ? 'All'
                    : group.category
                )
              }
              className="rounded-3xl bg-[#0A0A0A] hover:bg-[#121212] transition-colors p-6 flex flex-col justify-between gap-4 cursor-pointer"
            >
              <h3 className="text-sm sm:text-base font-bold text-white">
                {group.category}
              </h3>
              <p className="text-xs text-white/75 leading-relaxed">
                {group.items.join(', ')}.
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Experiments & Labs */}
      <section
        aria-labelledby="experiments-labs-title"
        className="w-full space-y-5 pb-10 border-b border-white/10"
      >
        <div className="space-y-2">
          <h2
            id="experiments-labs-title"
            className="text-lg sm:text-2xl font-bold text-white tracking-tight"
          >
            Experiments &amp; Labs
          </h2>
          <p className="text-xs sm:text-sm text-white/70">
            A collection of smaller experiments, prototypes, technical
            explorations, and unfinished ideas.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <SpreadingButton
            size="sm"
            active={selectedExperimentCategory === 'All'}
            onClick={() => setSelectedExperimentCategory('All')}
          >
            All
          </SpreadingButton>
          {EXPERIMENT_CATEGORIES.map((category) => (
            <SpreadingButton
              key={category}
              size="sm"
              active={selectedExperimentCategory === category}
              onClick={() => setSelectedExperimentCategory(category)}
            >
              {category}
            </SpreadingButton>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 w-full">
          {visibleExperiments.map((category) => (
            <div
              key={category}
              className="rounded-3xl bg-[#0A0A0A] p-6 flex items-center justify-between"
            >
              <h3 className="text-sm sm:text-base font-bold text-white">
                {category}
              </h3>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Research & Exploration */}
      <section
        aria-labelledby="research-exploration-title"
        className="w-full space-y-5 pb-10 border-b border-white/10"
      >
        <div className="space-y-1">
          <h2
            id="research-exploration-title"
            className="text-lg sm:text-2xl font-bold text-white tracking-tight"
          >
            Research &amp; Exploration
          </h2>
          <p className="text-xs sm:text-sm text-white/65">
            Topics I&apos;m interested in understanding more deeply:
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          {RESEARCH_TOPICS.map((topic) => (
            <div
              key={topic}
              className="rounded-3xl bg-[#0A0A0A] p-5 flex items-center"
            >
              <span className="text-xs sm:text-sm text-white">{topic}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Currently Exploring */}
      <section
        aria-labelledby="currently-exploring-title"
        className="w-full space-y-5 pb-10 border-b border-white/10"
      >
        <h2
          id="currently-exploring-title"
          className="text-lg sm:text-2xl font-bold text-white tracking-tight"
        >
          Currently Exploring
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          {exploringEntries.map((entry) => (
            <div
              key={entry.id}
              onClick={() => cycleEntryStatus(entry)}
              className="rounded-3xl bg-[#0A0A0A] hover:bg-[#121212] transition-colors p-6 flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-white/50">
                  <span>{entry.category}</span>
                  <span>{entry.status}</span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-white">
                  {entry.title}
                </h3>
                <p className="text-xs text-white/70 leading-relaxed">
                  {entry.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Developer Ecosystem */}
      <section
        aria-labelledby="developer-ecosystem-title"
        className="w-full space-y-5"
      >
        <div className="space-y-1">
          <h2
            id="developer-ecosystem-title"
            className="text-lg sm:text-2xl font-bold text-white tracking-tight"
          >
            Developer Ecosystem
          </h2>
          <p className="text-xs text-white/65">
            Connect my developer profiles and external platforms.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
          <div className="rounded-full bg-[#0A0A0A] px-6 sm:px-8 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <OfficialGithubSvg className="w-5 h-5 text-white shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-white">
                  GitHub
                </div>
                <div className="text-[11px] text-white/60 truncate">
                  github.com/thecodencoffee
                </div>
              </div>
            </div>
            <SpreadingButton
              size="sm"
              href="https://github.com/thecodencoffee"
              ariaLabel="GitHub github.com/thecodencoffee"
            >
              <OfficialGithubSvg className="w-4 h-4" />
              <span>GitHub</span>
            </SpreadingButton>
          </div>

          <div className="rounded-full bg-[#0A0A0A] px-6 sm:px-8 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <OfficialInstagramSvg className="w-5 h-5 text-white shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-white">
                  Instagram
                </div>
                <div className="text-[11px] text-white/60 truncate">
                  instagram.com/_codencoffee_
                </div>
              </div>
            </div>
            <SpreadingButton
              size="sm"
              href="https://instagram.com/_codencoffee_"
              ariaLabel="Instagram instagram.com/_codencoffee_"
            >
              <OfficialInstagramSvg className="w-4 h-4" />
              <span>Instagram</span>
            </SpreadingButton>
          </div>
        </div>
      </section>
    </div>
  );
};
