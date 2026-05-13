import { Injectable } from '@nestjs/common';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE_NAME, userPK, problemSK } from '../common/dynamo';
import type { Problem } from '@launchpad/shared-types';

/**
 * Generates practice problems for a topic.
 *
 * Phase 1: returns mock problems with topic-aware text.
 * Phase 2: real Claude call asking for strict JSON:
 *
 *   "Generate 2-3 practice problems for an engineer learning <topic>.
 *    Return a JSON array with shape:
 *    [{ problem: string, expectedConcepts: string[], difficulty: 'beginner'|...}, ...]
 *    Problems should range from beginner to intermediate. Use real code prompts
 *    where applicable, not abstract questions."
 *
 * Use Zod to validate the response. Mark generation as failed if validation
 * fails — don't crash, surface the error.
 */
@Injectable()
export class ProblemsService {
  async generate(topicSlug: string, title: string): Promise<Problem[]> {
    await new Promise((r) => setTimeout(r, 800));

    const mockProblems: Omit<Problem, 'id'>[] = [
      {
        topicSlug,
        problem: `Beginner: Explain in your own words what ${title} is and why it matters. Aim for 3-5 sentences.`,
        expectedConcepts: ['basic-understanding'],
        difficulty: 'beginner',
      },
      {
        topicSlug,
        problem: `Intermediate: Write a small code example that demonstrates a core idea from ${title}. Include a comment explaining what the code shows.`,
        expectedConcepts: ['practical-application'],
        difficulty: 'intermediate',
      },
      {
        topicSlug,
        problem: `Advanced: Describe a real situation where ${title} would be the wrong choice, and what you'd use instead.`,
        expectedConcepts: ['critical-thinking', 'tradeoffs'],
        difficulty: 'advanced',
      },
    ];

    const problems: Problem[] = mockProblems.map((p, i) => ({
      ...p,
      id: `${topicSlug}#${i + 1}`,
    }));

    await Promise.all(
      problems.map((p, i) =>
        ddb.send(
          new PutCommand({
            TableName: TABLE_NAME,
            Item: {
              PK: userPK(),
              SK: problemSK(topicSlug, i + 1),
              ...p,
            },
          }),
        ),
      ),
    );

    return problems;
  }
}
