import Link from 'next/link';

export default function Home() {
  return (
    <main className="min-h-screen p-12 max-w-3xl mx-auto">
      <h1 className="text-4xl font-bold mb-3">Launchpad</h1>
      <p className="text-lg text-gray-600 mb-10">
        Tell it what you want to learn. Get a module, problems, and a growing skill graph.
      </p>

      <div className="grid gap-4">
        <Link
          href="/learn"
          className="block p-6 rounded-lg border border-gray-200 hover:border-gray-400 transition"
        >
          <h2 className="text-xl font-semibold mb-1">Learn something new</h2>
          <p className="text-gray-600">Start a new topic.</p>
        </Link>

        <Link
          href="/graph"
          className="block p-6 rounded-lg border border-gray-200 hover:border-gray-400 transition"
        >
          <h2 className="text-xl font-semibold mb-1">Skill graph</h2>
          <p className="text-gray-600">See what you know and what's nearby.</p>
        </Link>

        <Link
          href="/topics"
          className="block p-6 rounded-lg border border-gray-200 hover:border-gray-400 transition"
        >
          <h2 className="text-xl font-semibold mb-1">All topics</h2>
          <p className="text-gray-600">Browse what you've started.</p>
        </Link>
      </div>
    </main>
  );
}
