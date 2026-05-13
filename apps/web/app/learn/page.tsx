'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '../../lib/api';

export default function LearnPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { topic } = await api.learnTopic({ title });
      router.push(`/topics/${topic.slug}`);
    } catch (err: any) {
      setError(err.message ?? 'Failed to start topic');
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen p-12 max-w-2xl mx-auto">
      <Link href="/" className="text-sm text-gray-600 hover:underline">
        ← Home
      </Link>
      <h1 className="text-3xl font-bold mt-2 mb-6">What do you want to learn?</h1>

      <form onSubmit={onSubmit} className="grid gap-4">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder='e.g. "AWS Lambda cold starts" or "PostgreSQL indexes"'
          required
          minLength={3}
          maxLength={120}
          className="border border-gray-300 rounded p-3 text-lg"
        />

        <button
          type="submit"
          disabled={loading}
          className="bg-black text-white rounded px-4 py-3 disabled:opacity-50"
        >
          {loading ? 'Generating module + problems…' : 'Start learning'}
        </button>

        {loading && (
          <p className="text-sm text-gray-500">
            The AI is writing a learning module and 3 practice problems. This takes
            about 15 seconds in the real version.
          </p>
        )}

        {error && <p className="text-red-600 text-sm">{error}</p>}
      </form>
    </main>
  );
}
