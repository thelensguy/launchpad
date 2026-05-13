import { Injectable } from '@nestjs/common';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { ddb, TABLE_NAME, userPK, problemSK } from '../common/dynamo';
import type { Problem } from '@launchpad/shared-types';

const anthropic = new Anthropic();
const MODEL = 'claude-sonnet-4-20250514';

const ProblemItemSchema = z.object({
  problem: z.string(),
  expectedConcepts: z.array(z.string()),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
});
const ProblemsResponseSchema = z.array(ProblemItemSchema).min(1);
type ProblemCore = z.infer<typeof ProblemItemSchema>;

function stripCodeFences(text: string): string {
  return text.trim().replace(/^```(?:\w+)?\n?/, '').replace(/\n?```$/, '').trim();
}

@Injectable()
export class ProblemsService {
  async generate(topicSlug: string, title: string): Promise<Problem[]> {
    const cores = await this.generateProblems(title, topicSlug);
    const sliced = cores.slice(0, 3);

    const problems: Problem[] = sliced.map((p, i) => ({
      ...p,
      topicSlug,
      id: `${topicSlug}#${i + 1}`,
    }));

    await Promise.all(
      problems.map((p, i) =>
        ddb.send(
          new PutCommand({
            TableName: TABLE_NAME,
            Item: { PK: userPK(), SK: problemSK(topicSlug, i + 1), ...p },
          }),
        ),
      ),
    );

    return problems;
  }

  private async generateProblems(title: string, topicSlug: string): Promise<ProblemCore[]> {
    console.log(`[ProblemsService] Calling real Claude API for problems: "${title}"`);
    try {
      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 2000,
        system:
          'You are creating practice problems for software engineers. ' +
          'Return only valid JSON with no markdown wrapping, prose, or explanation.',
        messages: [
          {
            role: 'user',
            content:
              `Generate 3 practice problems for an engineer learning about: ${title}\n\n` +
              'Return a JSON array with exactly this shape:\n' +
              '[{ "problem": string, "expectedConcepts": string[], "difficulty": "beginner"|"intermediate"|"advanced" }]\n\n' +
              'Rules:\n' +
              '- One problem per difficulty level: beginner, intermediate, advanced\n' +
              '- Problems should use real code prompts where applicable, not abstract questions\n' +
              '- expectedConcepts: 1-3 short slug-like strings (e.g. "cold-start", "memory-management")\n' +
              '- Return only the JSON array, nothing else',
          },
        ],
      });

      const block = response.content[0];
      if (block.type !== 'text') throw new Error('Unexpected content type from Claude');

      const parsed = JSON.parse(stripCodeFences(block.text));
      return ProblemsResponseSchema.parse(parsed);
    } catch (err) {
      console.error('[ProblemsService] Claude API error, using mock problems:', err);
      return this.mockProblems(title);
    }
  }

  private mockProblems(title: string): ProblemCore[] {
    return [
      {
        problem: `Beginner: Explain in your own words what ${title} is and why it matters. Aim for 3-5 sentences.`,
        expectedConcepts: ['basic-understanding'],
        difficulty: 'beginner',
      },
      {
        problem: `Intermediate: Write a small code example that demonstrates a core idea from ${title}. Include a comment explaining what the code shows.`,
        expectedConcepts: ['practical-application'],
        difficulty: 'intermediate',
      },
      {
        problem: `Advanced: Describe a real situation where ${title} would be the wrong choice, and what you'd use instead.`,
        expectedConcepts: ['critical-thinking', 'tradeoffs'],
        difficulty: 'advanced',
      },
    ];
  }
}
