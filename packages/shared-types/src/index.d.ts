export type TopicStatus = 'generating' | 'ready' | 'in-progress' | 'completed';
/** A skill node in the user's graph. */
export interface Topic {
    slug: string;
    title: string;
    status: TopicStatus;
    /** ISO timestamp of last submission or interaction. Drives visual fading. */
    lastPracticedAt: string | null;
    /** 0-100 aggregated from assessments. Drives node color intensity. */
    confidenceScore: number;
    createdAt: string;
}
/** The generated learning content for a topic. Long-form markdown. */
export interface Module {
    topicSlug: string;
    content: string;
    generatedAt: string;
}
/** A practice problem belonging to a topic. */
export interface Problem {
    id: string;
    topicSlug: string;
    problem: string;
    expectedConcepts: string[];
    difficulty: 'beginner' | 'intermediate' | 'advanced';
}
/** Feedback shape returned by the assessment AI. */
export interface Feedback {
    summary: string;
    strengths: string[];
    improvements: string[];
    conceptsCovered: string[];
    score: number;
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
/** Request body for POST /topics/learn. */
export interface LearnTopicInput {
    title: string;
}
/** Request body for POST /submissions. */
export interface SubmissionInput {
    topicSlug: string;
    problemId: string;
    solution: string;
}
