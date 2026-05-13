import type {
  GraphState,
  LearnTopicInput,
  Module,
  Problem,
  Submission,
  SubmissionInput,
  Topic,
} from '@launchpad/shared-types';

const BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:3001';

async function jsonFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json();
}

export const api = {
  learnTopic: (input: LearnTopicInput) =>
    jsonFetch<{ topic: Topic; module: Module; problems: Problem[] }>(
      '/topics/learn',
      { method: 'POST', body: JSON.stringify(input) },
    ),

  listTopics: () => jsonFetch<Topic[]>('/topics'),

  topicDetail: (slug: string) =>
    jsonFetch<{ topic: Topic | null; module: Module | null; problems: Problem[] }>(
      `/topics/${slug}`,
    ),

  submitSolution: (input: SubmissionInput) =>
    jsonFetch<Submission>('/submissions', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getGraph: () => jsonFetch<GraphState>('/graph'),

  suggestNext: (topicSlug: string) =>
    jsonFetch<{ created: Topic[]; edges: any[] }>('/graph/suggest-next', {
      method: 'POST',
      body: JSON.stringify({ topicSlug }),
    }),

  archiveTopic: (slug: string) =>
    jsonFetch<{ slug: string; status: 'archived' }>(`/topics/${slug}/archive`, {
      method: 'PATCH',
    }),
};
