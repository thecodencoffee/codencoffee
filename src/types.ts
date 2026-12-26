export type PageKey = 'home' | 'news' | 'discovery' | 'projects' | 'social';

export type ProjectCategory =
  | 'All'
  | 'Artificial Intelligence'
  | 'Web Development'
  | 'Software'
  | 'Automation'
  | 'Open Source'
  | 'Experiments';

export type ProjectStatus =
  | 'Completed'
  | 'In Development'
  | 'Experimental'
  | 'Concept'
  | 'Archived';

export interface ProjectItem {
  id: string;
  name: string; // 1. Project name
  description: string; // 2. Project description
  objective: string; // 3. Project objective
  problemAddressed: string; // 4. Problem it addresses
  keyFeatures: string[]; // 5. Key features
  technologies: string[]; // 6. Technologies used
  screenshots: string[]; // 7. Screenshots and previews
  developmentProcess: string; // 8. Development process
  challengesAndSolutions: string; // 9. Challenges and solutions
  status: ProjectStatus; // 10. Current development status
  githubRepoUrl: string; // 11. GitHub repository
  liveDemoUrl?: string; // 12. Live demo, if available
  categories: Exclude<ProjectCategory, 'All'>[];
  featured?: boolean;
  isOpenSource: boolean;
}

export interface GitHubUserProfile {
  login: string;
  name: string | null;
  avatar_url: string;
  html_url: string;
  bio: string | null;
  public_repos: number;
  followers: number;
  following: number;
}

export interface GitHubPublicRepo {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  created_at?: string;
  updated_at: string;
  pushed_at: string;
  homepage: string | null;
  topics: string[];
  private: boolean;
  visibility?: string;
}

export interface GitHubPublicEvent {
  id: string;
  type: string;
  public?: boolean;
  repo: {
    id?: number;
    name: string;
    url?: string;
  };
  payload?: {
    ref?: string | null;
    ref_type?: string | null;
    action?: string | null;
    description?: string | null;
    commits?: { sha?: string; message?: string }[];
    size?: number;
    release?: {
      tag_name?: string;
      name?: string | null;
      body?: string | null;
      html_url?: string;
    };
    pull_request?: {
      number?: number;
      title?: string;
      body?: string | null;
      html_url?: string;
      merged?: boolean;
    };
    issue?: {
      number?: number;
      title?: string;
      body?: string | null;
      html_url?: string;
    };
  };
  created_at: string;
}

export type NewsCategory = 'News' | 'Created' | 'Updated' | 'Release';

export interface GitHubNewsItem {
  id: string;
  date: string; // ISO string for strict chronological sorting
  year: number;
  displayDate: string; // e.g. "2026 12.25"
  category: NewsCategory;
  title: string;
  paragraphs: string[];
  repoName: string;
  repoUrl: string;
  eventUrl?: string;
  metaLines: string[];
}

export interface ExploringEntry {
  id: string;
  title: string;
  description: string;
  category: string;
  status: ProjectStatus;
}
