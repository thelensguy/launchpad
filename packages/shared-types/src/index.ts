// Domain types shared between the API and the web frontend.
// These shapes flow over the wire — keep them thin and serializable.

export type TopicStatus = 'generating' | 'ready' | 'in-progress' | 'completed' | 'archived';

/** A skill node in the user's graph. */
export interface Topic {
  slug: string;                // 'aws-lambda-cold-starts' — stable, URL-friendly
  title: string;               // 'AWS Lambda cold starts'
  status: TopicStatus;
  /** ISO timestamp of last submission or interaction. Drives visual fading. */
  lastPracticedAt: string | null;
  /** 0-100 aggregated from assessments. Drives node color intensity. */
  confidenceScore: number;
  /** 1-5 depth of mastery; drives node size in the graph. Defaults to 1. */
  masteryLevel: 1 | 2 | 3 | 4 | 5;
  /** Broad domain grouping (e.g. 'databases', 'networking'). Null until classified. */
  domain: string | null;
  /** Problem IDs the user has scored >= 80 on. */
  masteredProblems?: string[];
  createdAt: string;
}

/** The generated learning content for a topic. Long-form markdown. */
export interface Module {
  topicSlug: string;
  content: string;             // Markdown article
  generatedAt: string;
}

/** A practice problem belonging to a topic. */
export interface Problem {
  id: string;                  // `${topicSlug}#${n}`
  topicSlug: string;
  problem: string;             // Problem statement, possibly with code template
  expectedConcepts: string[];  // What the AI graded against
  difficulty: 'beginner' | 'intermediate' | 'advanced';
}

/** Feedback shape returned by the assessment AI. */
export interface Feedback {
  summary: string;
  strengths: string[];
  improvements: string[];
  conceptsCovered: string[];
  score: number;               // 0-100
}

export interface Submission {
  id: string;
  topicSlug: string;
  problemId: string;
  solution: string;
  feedback: Feedback | null;
  status: 'pending' | 'complete' | 'error';
  createdAt: string;
}

/** Edge in the skill graph — one topic leads to another. */
export interface Edge {
  fromSlug: string;
  toSlug: string;
  type: 'prerequisite' | 'adjacent';
  createdAt: string;
}

/** Shape returned by GET /graph — already React Flow-compatible. */
export interface GraphState {
  topics: Topic[];
  edges: Edge[];
}

export type KnowledgeLevel = 'eli5' | 'familiar' | 'practitioner';

/** Request body for POST /topics/learn. */
export interface LearnTopicInput {
  title: string;               // Free text — AI generates the slug
  level?: KnowledgeLevel;      // Defaults to 'familiar' server-side
}

/** Request body for POST /submissions. */
export interface SubmissionInput {
  topicSlug: string;
  problemId: string;
  solution: string;
}

/** Request body for POST /topics/:slug/new-problem. */
export interface NewProblemInput {
  problemId: string;
  currentScore: number;
  level?: KnowledgeLevel;
}
