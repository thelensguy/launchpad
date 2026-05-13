import { Injectable } from '@nestjs/common';
import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { v4 as uuid } from 'uuid';
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { ddb, TABLE_NAME, userPK, topicSK, problemSK } from '../common/dynamo';
import type { Problem, KnowledgeLevel } from '@launchpad/shared-types';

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
  async generate(topicSlug: string, title: string, level: KnowledgeLevel = 'familiar'): Promise<Problem[]> {
    const cores = await this.generateProblems(title, topicSlug, level);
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

  private levelPrompt(title: string, level: KnowledgeLevel): string {
    if (level === 'eli5') {
      return (
        `Generate 3 practice questions for someone who just learned the concept of ${title} for the first time. They have NO prior technical knowledge of this topic. Questions should:\n` +
        '- Test conceptual understanding using analogies and plain language\n' +
        '- NOT require writing code or knowing syntax\n' +
        '- Ask the student to explain the concept in their own words, or identify correct/incorrect statements about it\n' +
        '- Progress from very basic to slightly less basic\n\n' +
        'Return a JSON array with exactly this shape:\n' +
        '[{ "problem": string, "expectedConcepts": string[], "difficulty": "beginner"|"intermediate"|"advanced" }]\n\n' +
        'Rules:\n' +
        '- Use difficulty values: "beginner", "beginner", "intermediate" (no "advanced" for ELI5)\n' +
        '- expectedConcepts: 1-3 short slug-like strings (e.g. "basic-understanding", "analogy-mapping")\n' +
        '- Return only the JSON array, nothing else'
      );
    }
    if (level === 'practitioner') {
      return (
        `Generate 3 practice problems for an experienced engineer who already understands ${title} conceptually. Problems should:\n` +
        '- Focus on edge cases, failure modes, and tradeoffs\n' +
        `- Include at least one scenario where ${title} is the WRONG choice and ask them to explain why\n` +
        '- Require specific technical knowledge (syntax, config, real-world constraints)\n\n' +
        'Return a JSON array with exactly this shape:\n' +
        '[{ "problem": string, "expectedConcepts": string[], "difficulty": "beginner"|"intermediate"|"advanced" }]\n\n' +
        'Rules:\n' +
        '- Use difficulty values: "intermediate", "advanced", "advanced"\n' +
        '- expectedConcepts: 1-3 short slug-like strings (e.g. "failure-modes", "tradeoffs")\n' +
        '- Return only the JSON array, nothing else'
      );
    }
    // familiar (default)
    return (
      `Generate 3 practice problems for an engineer learning about: ${title}\n\n` +
      'Return a JSON array with exactly this shape:\n' +
      '[{ "problem": string, "expectedConcepts": string[], "difficulty": "beginner"|"intermediate"|"advanced" }]\n\n' +
      'Rules:\n' +
      '- One problem per difficulty level: beginner, intermediate, advanced\n' +
      '- Problems should use real code prompts where applicable, not abstract questions\n' +
      '- expectedConcepts: 1-3 short slug-like strings (e.g. "cold-start", "memory-management")\n' +
      '- Return only the JSON array, nothing else'
    );
  }

  private async generateProblems(title: string, topicSlug: string, level: KnowledgeLevel): Promise<ProblemCore[]> {
    console.log(`[ProblemsService] Calling real Claude API for problems: "${title}" (level: ${level})`);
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
            content: this.levelPrompt(title, level),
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

  async generateReplacement(
    topicSlug: string,
    problemId: string,
    currentScore: number,
    level: KnowledgeLevel = 'familiar',
  ): Promise<Problem> {
    const [topicRes, problemRes] = await Promise.all([
      ddb.send(new GetCommand({ TableName: TABLE_NAME, Key: { PK: userPK(), SK: topicSK(topicSlug) } })),
      ddb.send(new GetCommand({ TableName: TABLE_NAME, Key: { PK: userPK(), SK: `PROBLEM#${problemId}` } })),
    ]);
    const title: string = topicRes.Item?.title ?? topicSlug;
    const originalText: string = problemRes.Item?.problem ?? '(original problem not found)';
    const originalDifficulty: string = problemRes.Item?.difficulty ?? 'intermediate';

    console.log(`[ProblemsService] Calling real Claude API for replacement problem: "${title}" (score: ${currentScore})`);

    let core: ProblemCore;
    try {
      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 1000,
        system:
          'You are creating a replacement practice problem for a software engineer. ' +
          'Return only valid JSON with no markdown wrapping, prose, or explanation.',
        messages: [
          {
            role: 'user',
            content:
              `The user just answered this problem about ${title}:\n"${originalText}"\n` +
              `They scored ${currentScore}/100 (original difficulty: ${originalDifficulty}).\n\n` +
              'Generate ONE new problem on the same concept that:\n' +
              '- Approaches it from a completely different angle\n' +
              `- Is slightly harder if score >= 80, similar difficulty if score < 80\n` +
              '- Cannot be answered correctly using the same answer they just gave\n\n' +
              'Return a single JSON object with exactly this shape:\n' +
              '{ "problem": string, "expectedConcepts": string[], "difficulty": "beginner"|"intermediate"|"advanced" }\n' +
              'Return only the JSON object, nothing else.',
          },
        ],
      });

      const block = response.content[0];
      if (block.type !== 'text') throw new Error('Unexpected content type from Claude');
      core = ProblemItemSchema.parse(JSON.parse(stripCodeFences(block.text)));
    } catch (err) {
      console.error('[ProblemsService] Claude API error generating replacement, using fallback:', err);
      core = {
        problem: `Try this angle on ${title}: describe a real-world scenario where getting this wrong would cause a production incident, and explain how you would prevent it.`,
        expectedConcepts: ['applied-understanding', 'failure-modes'],
        difficulty: currentScore >= 80 ? 'advanced' : (originalDifficulty as ProblemCore['difficulty']),
      };
    }

    const newId = `${topicSlug}#r-${uuid()}`;
    const problem: Problem = { ...core, id: newId, topicSlug };

    await ddb.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: { PK: userPK(), SK: `PROBLEM#${newId}`, ...problem },
      }),
    );

    return problem;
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
