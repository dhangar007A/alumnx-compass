import type { Listing, Profile } from "./domain/ranking.mts";
export type Candidate = Profile & { education?: string };
export type Job = Listing & {
  company?: string;
  location?: string;
  experienceText?: string;
};
export type Result = {
  job: Job;
  matched: string[];
  unverified: string[];
  group: string;
  experience: string;
};
export type Rating = "Happy" | "Neutral" | "Not happy";
export type Meter = {
  stage: string;
  model: string;
  input: number;
  output: number;
  thinking: number;
  nano: number | null;
};
export type Reply = {
  answer: string;
  topic: string;
  sources?: { heading: string; page: number; id: string; excerpt?: string }[];
  duration?: number;
  jobs?: Result[];
  meter?: Meter[];
  missing?: boolean;
  retry?: boolean;
  profile?: Candidate;
  keyword?: string;
  awaitingKeyword?: boolean;
  allJobs?: Job[];
  workMode?: Job["workMode"];
  plan?: string;
  estimate?: Rating;
};
export type Turn = Reply & {
  id: string;
  question: string;
  created: string;
  rating?: Rating;
};
export type Thread = {
  id: string;
  title: string;
  updated: string;
  turns: Turn[];
};
export type Stats = {
  duration?: number;
  id: string;
  topic: string;
  rating?: Rating;
  estimate?: Rating;
  missing?: boolean;
  created: string;
  meter?: Meter[];
};
export const kbUrl =
  "https://docs.google.com/document/d/12lz4L7rbOod86ouZ_ir5pd_uwySbnuw6uUKwNaZcd84/edit?usp=sharing";
