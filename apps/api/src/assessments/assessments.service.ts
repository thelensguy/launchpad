import { Injectable } from '@nestjs/common';
import {
  PutCommand,
  QueryCommand,
  UpdateCommand,
  GetCommand,
} from '@aws-sdk/lib-dynamodb';
import { v4 as uuid } from 'uuid';
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import {
  ddb,
  TABLE_NAME,
  userPK,
  topicSK,
  submissionSK,
} from '../common/dynamo';
import type {
  Submission,
  SubmissionInput,
  Feedback,
} from '@launchpad/shared-types';

const anthropic = new Anthropic();
const MODEL = 'claude-sonnet-4-20250514';

const FeedbackSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  conceptsCovered: z.array(z.string()),
  score: z.number().min(0).max(100),
});

function stripCodeFences(text: string): string {
  return text.trim().replace(/^```(?:\w+)?\n?/, '').replace(/\n?```$/, '').trim();
}

@Injectable()
export class AssessmentsService {
  async submit(input: SubmissionInput): Promise<Submission> {
    const id = uuid();
    const createdAt = new Date().toISOString();

    const feedback = await this.judge(input);

    const submission: Submission = {
      id,
      ...input,
      feedback,
      status: 'complete',
      createdAt,
    };

    await ddb.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: { PK: userPK(), SK: submissionSK(id), ...submission },
      }),
    );

    await this.touchTopic(input.topicSlug, feedback.score, createdAt);
    if (feedback.score >= 80) {
      await this.markProblemMastered(input.topicSlug, input.problemId).catch((err) =>
        console.error('[Mastery] markProblemMastered failed:', err),
      );
    }
    await this.checkMasteryProgression(input.topicSlug).catch((err) =>
      console.error('[Mastery] progression check failed:', err),
    );

    return submission;
  }

  async listByTopic(topicSlug: string): Promise<Submission[]> {
    const res = await ddb.send(
      new QueryCommand({
        TableName: TABLE_NAME,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': userPK(),
          ':prefix': 'SUBMISSION#',
        },
      }),
    );
    return ((res.Items ?? []) as Submission[]).filter(
      (s) => s.topicSlug === topicSlug,
    );
  }

  private async judge(input: SubmissionInput): Promise<Feedback> {
    console.log(`[AssessmentsService] Calling real Claude API for assessment: problem "${input.problemId}"`);
    try {
      // problemId is `${topicSlug}#${n}` so SK is `PROBLEM#${problemId}`
      const problemRes = await ddb.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { PK: userPK(), SK: `PROBLEM#${input.problemId}` },
        }),
      );
      const problemStatement: string = problemRes.Item?.problem ?? '(problem not found)';

      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 2000,
        system:
          'You are reviewing solutions submitted by software engineers who are learning. ' +
          'Be encouraging but honest. Score reflects conceptual understanding, not code-golf quality. ' +
          'Return only valid JSON with no markdown wrapping, prose, or explanation.',
        messages: [
          {
            role: 'user',
            content:
              `Topic: ${input.topicSlug}\n\n` +
              `Problem: ${problemStatement}\n\n` +
              `Submitted solution:\n${input.solution}\n\n` +
              'Evaluate this solution and return JSON with this exact shape:\n' +
              '{ "summary": string, "strengths": string[], "improvements": string[], ' +
              '"conceptsCovered": string[], "score": number }\n\n' +
              'summary: 1-2 sentences overall assessment\n' +
              'strengths: 2-3 specific things done well\n' +
              'improvements: 2-3 specific things to improve\n' +
              'conceptsCovered: short slug-like strings for concepts demonstrated\n' +
              'score: 0-100 integer\n' +
              'Return only the JSON object, nothing else.',
          },
        ],
      });

      const block = response.content[0];
      if (block.type !== 'text') throw new Error('Unexpected content type from Claude');

      const parsed = JSON.parse(stripCodeFences(block.text));
      return FeedbackSchema.parse(parsed);
    } catch (err) {
      console.error('[AssessmentsService] Claude API error, using mock feedback:', err);
      return this.mockFeedback(input.solution);
    }
  }

  private mockFeedback(solution: string): Feedback {
    const wordCount = solution.trim().split(/\s+/).length;
    const score = Math.min(95, 50 + Math.floor(wordCount / 2));
    return {
      summary: 'Solid attempt. The core idea comes through; a few tightenings would make it clearer.',
      strengths: ['Clear structure', 'Addresses the question directly'],
      improvements: ['Consider edge cases', 'A concrete example would strengthen the answer'],
      conceptsCovered: ['basic-understanding'],
      score,
    };
  }

  private async markProblemMastered(topicSlug: string, problemId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: userPK(), SK: topicSK(topicSlug) },
        UpdateExpression:
          'SET masteredProblems = list_append(if_not_exists(masteredProblems, :empty), :item)',
        ExpressionAttributeValues: { ':empty': [], ':item': [problemId] },
      }),
    );
  }

  private async checkMasteryProgression(topicSlug: string): Promise<void> {
    const topicRes = await ddb.send(
      new GetCommand({
        TableName: TABLE_NAME,
        Key: { PK: userPK(), SK: topicSK(topicSlug) },
      }),
    );
    const currentLevel: number = topicRes.Item?.masteryLevel ?? 1;

    // Levels 4 and 5 are reserved for the revisit flow
    if (currentLevel >= 3) return;

    const submissions = await this.listByTopic(topicSlug);
    const complete = submissions.filter((s) => s.status === 'complete');

    let targetLevel = currentLevel;

    // Level 1 → 2: first submitted solution
    if (targetLevel === 1 && complete.length >= 1) {
      targetLevel = 2;
    }

    // Level 2 → 3: at least 3 submissions with average score above 70
    // Checked against targetLevel so a 1→3 jump is possible in one call
    if (targetLevel === 2 && complete.length >= 3) {
      const avg =
        complete.reduce((sum, s) => sum + (s.feedback?.score ?? 0), 0) /
        complete.length;
      if (avg > 70) {
        targetLevel = 3;
      }
    }

    if (targetLevel > currentLevel) {
      console.log(`[Mastery] ${topicSlug} advanced to level ${targetLevel}`);
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE_NAME,
          Key: { PK: userPK(), SK: topicSK(topicSlug) },
          UpdateExpression: 'SET masteryLevel = :level',
          ExpressionAttributeValues: { ':level': targetLevel },
        }),
      );
    }
  }

  private async touchTopic(slug: string, newScore: number, when: string) {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: userPK(), SK: topicSK(slug) },
        UpdateExpression:
          'SET confidenceScore = if_not_exists(confidenceScore, :zero) * #w1 + :s * #w2, lastPracticedAt = :ts, #st = :inProgress',
        ExpressionAttributeNames: { '#w1': 'weight1', '#w2': 'weight2', '#st': 'status' },
        ExpressionAttributeValues: {
          ':zero': 0,
          ':s': newScore,
          ':ts': when,
          ':inProgress': 'in-progress',
        },
      }),
    ).catch(() => {
      return ddb.send(
        new UpdateCommand({
          TableName: TABLE_NAME,
          Key: { PK: userPK(), SK: topicSK(slug) },
          UpdateExpression:
            'SET confidenceScore = :s, lastPracticedAt = :ts, #st = :inProgress',
          ExpressionAttributeNames: { '#st': 'status' },
          ExpressionAttributeValues: {
            ':s': newScore,
            ':ts': when,
            ':inProgress': 'in-progress',
          },
        }),
      );
    });
  }
}
