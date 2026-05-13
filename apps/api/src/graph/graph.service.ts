import { Injectable } from '@nestjs/common';
import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import slugify from 'slugify';
import { ddb, TABLE_NAME, userPK, edgeSK } from '../common/dynamo';
import type { Edge, GraphState, Topic } from '@launchpad/shared-types';

const anthropic = new Anthropic();
const MODEL = 'claude-sonnet-4-20250514';

const SuggestionSchema = z.object({ title: z.string(), reason: z.string() });
const SuggestionsResponseSchema = z.array(SuggestionSchema).min(1);

function stripCodeFences(text: string): string {
  return text.trim().replace(/^```(?:\w+)?\n?/, '').replace(/\n?```$/, '').trim();
}

@Injectable()
export class GraphService {
  async getState(): Promise<GraphState> {
    const res = await ddb.send(
      new QueryCommand({
        TableName: TABLE_NAME,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': userPK() },
      }),
    );

    const items = res.Items ?? [];
    const topics = (items.filter((i) => i.SK.startsWith('TOPIC#')) as Topic[])
      .filter((t) => t.status !== 'archived');
    const activeSlugs = new Set(topics.map((t) => t.slug));
    const edges = (items.filter((i) => i.SK.startsWith('EDGE#')) as Edge[])
      .filter((e) => activeSlugs.has(e.fromSlug) && activeSlugs.has(e.toSlug));

    return { topics, edges };
  }

  async suggestNext(fromSlug: string): Promise<{ created: Topic[]; edges: Edge[] }> {
    const state = await this.getState();
    const fromTopic = state.topics.find((t) => t.slug === fromSlug);
    if (!fromTopic) return { created: [], edges: [] };

    const existingTitles = state.topics.map((t) => t.title);
    const suggested = await this.generateSuggestions(fromTopic.title, existingTitles);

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
        masteryLevel: 1,
        domain: null,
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

  private async generateSuggestions(fromTitle: string, existingTitles: string[]): Promise<string[]> {
    console.log(`[GraphService] Calling real Claude API for suggestions from: "${fromTitle}"`);
    try {
      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 2000,
        system:
          'You are a curriculum designer for software engineers. ' +
          'Return only valid JSON with no markdown wrapping, prose, or explanation.',
        messages: [
          {
            role: 'user',
            content:
              `The user just completed learning about: ${fromTitle}\n\n` +
              `They already know: ${existingTitles.join(', ')}\n\n` +
              'Suggest 3-5 topics that are natural next steps — adjacent concepts, ' +
              'deeper dives, or related techniques. Do not suggest anything already in the existing list.\n\n' +
              'Return a JSON array with this shape:\n' +
              '[{ "title": string, "reason": string }]\n\n' +
              'title: a short, specific topic name (e.g. "DynamoDB Global Secondary Indexes")\n' +
              'reason: one sentence explaining why this is a good next step\n' +
              'Return only the JSON array, nothing else.',
          },
        ],
      });

      const block = response.content[0];
      if (block.type !== 'text') throw new Error('Unexpected content type from Claude');

      const parsed = JSON.parse(stripCodeFences(block.text));
      const validated = SuggestionsResponseSchema.parse(parsed);
      return validated.map((s) => s.title);
    } catch (err) {
      console.error('[GraphService] Claude API error, using mock suggestions:', err);
      return this.mockSuggestions(fromTitle);
    }
  }

  private mockSuggestions(fromTitle: string): string[] {
    return [
      `${fromTitle} — common pitfalls`,
      `${fromTitle} in production`,
      `Related: testing ${fromTitle}`,
    ];
  }
}
