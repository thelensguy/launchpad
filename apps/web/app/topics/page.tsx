'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../../lib/api';
import type { Topic } from '@launchpad/shared-types';

export default function TopicsPage() {
  const [topics, setTopics] = useState<Topic[] | null>(null);

  useEffect(() => {
    api.listTopics().then(setTopics);
  }, []);

  if (!topics) return <main className="p-12">Loading…</main>;

  return (
    <main className="min-h-screen p-12 max-w-3xl mx-auto">
      <Link href="/" className="text-sm text-gray-600 hover:underline">
        ← Home
      </Link>
      <h1 className="text-3xl font-bold mt-2 mb-6">All topics</h1>

      {topics.length === 0 ? (
        <p className="text-gray-500">
          Nothing yet.{' '}
          <Link href="/learn" className="text-blue-600 underline">
            Start a topic →
          </Link>
        </p>
      ) : (
        <ul className="divide-y divide-gray-200">
          {topics.map((t) => (
            <li key={t.slug}>
              <Link
                href={`/topics/${t.slug}`}
                className="block py-4 hover:bg-gray-50 -mx-2 px-2 rounded"
              >
                <p className="font-medium">{t.title}</p>
                <p className="text-sm text-gray-500">
                  {t.status} · confidence {t.confidenceScore}/100
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
