import { Injectable } from '@nestjs/common';
import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import slugify from 'slugify';
import {
  ddb,
  TABLE_NAME,
  userPK,
  edgeSK,
} from '../common/dynamo';
import type { Edge, GraphState, Topic } from '@launchpad/shared-types';

@Injectable()
export class GraphService {
  /** Returns all topics and edges in one shape ready for the frontend. */
  async getState(): Promise<GraphState> {
    const res = await ddb.send(
      new QueryCommand({
        TableName: TABLE_NAME,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': userPK() },
      }),
    );

    const items = res.Items ?? [];
    const topics = items.filter((i) => i.SK.startsWith('TOPIC#')) as Topic[];
    const edges = items.filter((i) => i.SK.startsWith('EDGE#')) as Edge[];

    return { topics, edges };
  }

  /**
   * Suggest 3-5 topics adjacent to the given one. The prompt includes the
   * user's existing topics so the AI doesn't suggest duplicates and can
   * form a coherent learning progression.
   *
   * Phase 1: mocked suggestions based on the topic name.
   * Phase 2: real Claude call:
   *
   *   "The user just completed learning <topicTitle>. They already know:
   *    <list of existing topic titles>. Suggest 3-5 topics that are natural
   *    next steps from <topicTitle> — adjacent concepts, deeper dives, or
   *    related techniques. Do not suggest anything in the existing list.
   *    Return JSON: [{ title: string, reason: string }, ...]"
   *
   * Each suggestion becomes:
   *   - A new TOPIC record with status='ready' (not 'generating' — these
   *     are placeholders, content is generated when user clicks to learn)
   *   - An EDGE record connecting the source topic to the new one
   */
  async suggestNext(fromSlug: string): Promise<{ created: Topic[]; edges: Edge[] }> {
    const state = await this.getState();
    const fromTopic = state.topics.find((t) => t.slug === fromSlug);
    if (!fromTopic) return { created: [], edges: [] };

    await new Promise((r) => setTimeout(r, 700));

    const suggested = this.mockSuggestions(fromTopic.title);

    const now = new Date().toISOString();
    const existingSlugs = new Set(state.topics.map((t) => t.slug));

    const created: Topic[] = [];
    const newEdges: Edge[] = [];

    for (const title of suggested) {
      const slug = slugify(title, { lower: true, strict: true });
      if (existingSlugs.has(slug)) continue;

      const topic: Topic = {
        slug,
        title,
        status: 'ready',
        lastPracticedAt: null,
        confidenceScore: 0,
        createdAt: now,
      };

      const edge: Edge = {
        fromSlug,
        toSlug: slug,
        type: 'adjacent',
        createdAt: now,
      };

      await ddb.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: { PK: userPK(), SK: `TOPIC#${slug}`, ...topic },
        }),
      );
      await ddb.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: { PK: userPK(), SK: edgeSK(fromSlug, slug), ...edge },
        }),
      );

      created.push(topic);
      newEdges.push(edge);
    }

    return { created, edges: newEdges };
  }

  private mockSuggestions(fromTitle: string): string[] {
    // Replace with real Claude call in Phase 2.
    return [
      `${fromTitle} — common pitfalls`,
      `${fromTitle} in production`,
      `Related: testing ${fromTitle}`,
    ];
  }
}
