'use client';

import { useState } from 'react';
import { api } from '../lib/api';
import type { Feedback, KnowledgeLevel, Problem } from '@launchpad/shared-types';

export function SubmissionForm({
  topicSlug,
  problem: initialProblem,
  level = 'familiar',
}: {
  topicSlug: string;
  problem: Problem;
  level?: KnowledgeLevel;
}) {
  const [activeProblem, setActiveProblem] = useState<Problem>(initialProblem);
  const [solution, setSolution] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [loadingVariation, setLoadingVariation] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const submission = await api.submitSolution({
        topicSlug,
        problemId: activeProblem.id,
        solution,
      });
      setFeedback(submission.feedback);
    } catch (err: any) {
      setError(err.message ?? 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function onTryVariation() {
    if (!feedback) return;
    setLoadingVariation(true);
    setError(null);
    try {
      const next = await api.newProblem(topicSlug, {
        problemId: activeProblem.id,
        currentScore: feedback.score,
        level,
      });
      setActiveProblem(next);
      setSolution('');
      setFeedback(null);
    } catch (err: any) {
      setError(err.message ?? 'Failed to generate new problem');
    } finally {
      setLoadingVariation(false);
    }
  }

  return (
    <div className="grid gap-3">
      <p className="mb-1">{activeProblem.problem}</p>

      <form onSubmit={onSubmit} className="grid gap-3">
        <textarea
          value={solution}
          onChange={(e) => setSolution(e.target.value)}
          required
          rows={6}
          placeholder="Your solution — code or written answer"
          className="border border-gray-300 rounded p-2 font-mono text-sm"
          disabled={!!feedback}
        />

        {!feedback && (
          <button
            type="submit"
            disabled={submitting}
            className="bg-black text-white rounded px-4 py-2 text-sm disabled:opacity-50 justify-self-start"
          >
            {submitting ? 'Evaluating…' : 'Submit'}
          </button>
        )}
      </form>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {feedback && (
        <div className="mt-4 p-4 bg-gray-50 rounded text-sm">
          <p className="font-semibold mb-2">Feedback ({feedback.score}/100)</p>
          <p className="mb-3">{feedback.summary}</p>

          <p className="font-semibold mt-2">Strengths</p>
          <ul className="list-disc pl-5">
            {feedback.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>

          <p className="font-semibold mt-2">Improvements</p>
          <ul className="list-disc pl-5">
            {feedback.improvements.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>

          <button
            onClick={onTryVariation}
            disabled={loadingVariation}
            className="mt-4 text-sm text-blue-600 hover:underline disabled:opacity-50"
          >
            {loadingVariation
              ? 'Generating…'
              : feedback.score >= 80
              ? 'Try a harder variation →'
              : 'Try again with a different angle →'}
          </button>
        </div>
      )}
    </div>
  );
}
