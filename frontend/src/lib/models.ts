export interface Profile {
  id: string;
  fullName: string;
  title: string;
  bio: string;
  location: string | null;
  avatarUrl: string | null;
  resumeUrl: string | null;
}
export interface Experience {
  id: string;
  company: string;
  position: string;
  description: string;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  datePrecision: "month";
  technologies: string[];
}
export interface Education {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startDate: string;
  endDate: string | null;
  datePrecision: "year" | "month" | "day";
  gpa: number | null;
}
export interface SkillCategory {
  id: string;
  name: string;
  skills: { id: string; name: string; icon: string | null }[];
}
export interface Category {
  slug: string;
  name: string;
}
export interface Project {
  id: string;
  slug: string;
  title: string;
  summary: string;
  imageUrl: string | null;
  githubUrl: string | null;
  demoUrl: string | null;
  isFeatured: boolean;
  category: Category;
  technologies: string[];
}
export interface ProjectDetail {
  overview: Project;
  description: string;
  goal: string | null;
  architecture: string | null;
  challenges: string | null;
  solutions: string | null;
  images: { url: string; alt: string }[];
  demoVideoUrl?: string | null;
}
export interface SocialLink {
  id: string;
  platform: string;
  url: string;
}
export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}
export interface ContactRequest {
  name: string;
  email: string;
  subject: string;
  message: string;
  website: string;
  turnstileToken: string;
}
