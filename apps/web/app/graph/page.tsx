'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge as RFEdge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { api } from '../../lib/api';
import { fadeFromLastPracticed, colorFromConfidence } from '../../lib/visual';
import type { Edge, GraphState, Topic } from '@launchpad/shared-types';

export default function GraphPage() {
  const router = useRouter();
  const [state, setState] = useState<GraphState | null>(null);

  useEffect(() => {
    api.getGraph().then(setState);
  }, []);

  const { nodes, edges } = useMemo(() => {
    if (!state) return { nodes: [], edges: [] };
    return graphToReactFlow(state);
  }, [state]);

  return (
    <main className="min-h-screen flex flex-col">
      <header className="p-6 border-b flex items-center justify-between">
        <div>
          <Link href="/" className="text-sm text-gray-600 hover:underline">
            ← Home
          </Link>
          <h1 className="text-2xl font-bold mt-1">Skill graph</h1>
        </div>
        <Link
          href="/learn"
          className="bg-black text-white rounded px-3 py-2 text-sm"
        >
          + Learn a topic
        </Link>
      </header>

      <div className="flex-1" style={{ height: 'calc(100vh - 100px)' }}>
        {state && state.topics.length === 0 ? (
          <div className="flex h-full items-center justify-center text-gray-500">
            <p>
              Your graph is empty.{' '}
              <Link href="/learn" className="text-blue-600 underline">
                Start by learning a topic →
              </Link>
            </p>
          </div>
        ) : (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodeClick={(_, node) => router.push(`/topics/${node.id}`)}
            fitView
          >
            <Background />
            <Controls />
            <MiniMap />
          </ReactFlow>
        )}
      </div>
    </main>
  );
}

/**
 * Maps domain GraphState to React Flow's node/edge shape. Positions are
 * computed with a simple radial layout for v1. Replace with dagre or elkjs
 * later if the graph grows large.
 */
function graphToReactFlow(state: GraphState): {
  nodes: Node[];
  edges: RFEdge[];
} {
  const centerX = 400;
  const centerY = 300;
  const radius = 200;
  const n = state.topics.length;

  const MASTERY_WIDTH: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 100,
    2: 115,
    3: 130,
    4: 145,
    5: 160,
  };

  const nodes: Node[] = state.topics.map((t, i) => {
    const angle = (i / Math.max(n, 1)) * Math.PI * 2;
    const opacity = fadeFromLastPracticed(t.lastPracticedAt);
    const color = colorFromConfidence(t.confidenceScore);
    const width = MASTERY_WIDTH[t.masteryLevel ?? 1];

    return {
      id: t.slug,
      position: {
        x: centerX + Math.cos(angle) * radius,
        y: centerY + Math.sin(angle) * radius,
      },
      data: { label: t.title },
      style: {
        background: color,
        color: 'white',
        opacity,
        border: 'none',
        borderRadius: 8,
        padding: 10,
        fontSize: 12,
        width,
      },
    };
  });

  const edges: RFEdge[] = state.edges.map((e: Edge) => ({
    id: `${e.fromSlug}->${e.toSlug}`,
    source: e.fromSlug,
    target: e.toSlug,
    animated: e.type === 'adjacent',
  }));

  return { nodes, edges };
}
