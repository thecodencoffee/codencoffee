export type PageKey = 'home' | 'discovery' | 'projects' | 'social';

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
  updated_at: string;
  pushed_at: string;
  homepage: string | null;
  topics: string[];
  private: boolean;
  visibility?: string;
}

export interface ExploringEntry {
  id: string;
  title: string;
  description: string;
  category: string;
  status: ProjectStatus;
}
