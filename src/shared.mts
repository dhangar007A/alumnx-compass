import type { Listing, Profile } from "./domain/ranking.mts";
export type Candidate = Profile & { education?: string };
export type JobView = { turnId: string; visible: number[] };
export type Job = Listing & {
  company?: string;
  experienceText?: string;
};
export type Result = {
  helpful?: boolean;
  job: Job;
  matched: string[];
  unverified: string[];
  group: string;
  family?: string;
  target?: string;
  gapMonths?: number;
  nearStretch?: boolean;
  role?: boolean | null;
  points?: { skills: number; role: number; experience: number };
  experience: string;
};
export type Rating = "Happy" | "Neutral" | "Not happy";
export type DailyUsage = { limit: number; total: number; sentiment: number };
export type Meter = {
  duration?: number;
  failure?:
    | "access"
    | "budget"
    | "rate"
    | "request"
    | "unavailable"
    | "invalid"
    | "unsupported";
  stage: string;
  model: string;
  input: number;
  output: number;
  thinking: number;
  nano: number | null;
};
export type Lookup = {
  candidates: number;
  duration: number;
  citedRank?: number;
};
export type JobAction =
  "Keyword search" | "Profile search" | "Filter" | "Listing";
export type Reply = {
  limited?: boolean;
  lookup?: Lookup;
  jobAction?: JobAction;
  jobDuration?: number;
  localOnly?: boolean;
  answer: string;
  topic: string;
  sources?: { heading: string; page: number; id: string; excerpt?: string }[];
  duration?: number;
  jobs?: Result[];
  jobRef?: { turnId: string; index: number };
  shortlistSize?: number;
  meter?: Meter[];
  missing?: boolean;
  retry?: boolean;
  profile?: Candidate;
  keyword?: string;
  awaitingKeyword?: boolean;
  awaitingMode?: boolean;
  allJobs?: Job[];
  workMode?: Job["workMode"];
  workModes?: NonNullable<Job["workMode"]>[];
  cities?: string[];
  plan?: string;
  week?: number;
  detail?:
    | "fee"
    | "mockInterviews"
    | "interviewCount"
    | "certificate"
    | "payment"
    | "week";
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
  limited?: boolean;
  trace?: {
    route:
      | JobAction
      | "Greeting"
      | "Clarification"
      | "Direct"
      | "Retrieval"
      | "Search"
      | "Knowledge";
    citations: number;
    lookup?: Lookup;
    jobDuration?: number;
    listings?: number;
    filtered?: boolean;
    pool?: number;
    positive: number;
    negative: number;
  };
  retry?: boolean;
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
