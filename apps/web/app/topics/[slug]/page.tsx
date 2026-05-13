'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import { api } from '../../../lib/api';
import type { Module, Problem, Topic } from '@launchpad/shared-types';
import { SubmissionForm } from '../../../components/SubmissionForm';

export default function TopicDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const [data, setData] = useState<{
    topic: Topic | null;
    module: Module | null;
    problems: Problem[];
  } | null>(null);

  useEffect(() => {
    if (!params.slug) return;
    api.topicDetail(params.slug).then(setData);
  }, [params.slug]);

  if (!data) return <main className="p-12">Loading…</main>;
  if (!data.topic) return <main className="p-12">Topic not found.</main>;

  return (
    <main className="min-h-screen p-12 max-w-3xl mx-auto">
      <Link href="/graph" className="text-sm text-gray-600 hover:underline">
        ← Graph
      </Link>
      <h1 className="text-3xl font-bold mt-2 mb-2">{data.topic.title}</h1>
      <p className="text-sm text-gray-500 mb-8">
        Confidence: {data.topic.confidenceScore} / 100 · Status: {data.topic.status}
      </p>

      {data.module && (
        <article className="prose max-w-none mb-12">
          <ReactMarkdown>{data.module.content}</ReactMarkdown>
        </article>
      )}

      <section>
        <h2 className="text-2xl font-bold mb-4">Practice</h2>
        {data.problems.map((p) => (
          <div
            key={p.id}
            className="mb-8 border border-gray-200 rounded-lg p-6"
          >
            <p className="text-xs uppercase tracking-wide text-gray-500 mb-2">
              {p.difficulty}
            </p>
            <p className="mb-4">{p.problem}</p>
            <SubmissionForm topicSlug={data.topic!.slug} problem={p} />
          </div>
        ))}
      </section>

      <div className="mt-12 pt-8 border-t flex items-center justify-between">
        <button
          onClick={() => api.suggestNext(data.topic!.slug).then(() => window.location.reload())}
          className="text-sm text-blue-600 hover:underline"
        >
          I get this — suggest what to learn next →
        </button>
        <button
          onClick={() => {
            if (window.confirm('Are you sure? This hides the topic from your graph.')) {
              api.archiveTopic(data.topic!.slug).then(() => router.push('/graph'));
            }
          }}
          className="text-sm text-gray-400 hover:text-red-500"
        >
          Archive topic
        </button>
      </div>
    </main>
  );
}
