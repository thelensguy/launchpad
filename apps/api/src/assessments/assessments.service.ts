import { Injectable } from '@nestjs/common';
import {
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { v4 as uuid } from 'uuid';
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

/**
 * Assesses a submitted solution and updates the topic's confidence score.
 *
 * Phase 1: mocked AI feedback, deterministic-ish based on solution length.
 * Phase 2: real Claude call:
 *
 *   "You are reviewing a solution from an engineer learning <topic>. The
 *    problem was: <problem>. They submitted: <solution>.
 *    Return JSON: { summary, strengths[], improvements[], conceptsCovered[],
 *    score (0-100) }. Be encouraging but honest. Score reflects whether they
 *    appear to understand the concept, not code golf quality."
 */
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
        Item: {
          PK: userPK(),
          SK: submissionSK(id),
          ...submission,
        },
      }),
    );

    // Update the topic's confidenceScore (running average) and lastPracticedAt.
    // Note: in production, do this as a transaction with the submission write.
    await this.touchTopic(input.topicSlug, feedback.score, createdAt);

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
    await new Promise((r) => setTimeout(r, 1200));

    // Crude heuristic just to make the mock feel responsive to input length.
    // Real version: Claude call with structured JSON output + Zod validation.
    const wordCount = input.solution.trim().split(/\s+/).length;
    const score = Math.min(95, 50 + Math.floor(wordCount / 2));

    return {
      summary:
        'Solid attempt. The core idea comes through; a few tightenings would make it clearer.',
      strengths: ['Clear structure', 'Addresses the question directly'],
      improvements: [
        'Consider edge cases',
        'A concrete example would strengthen the answer',
      ],
      conceptsCovered: ['basic-understanding'],
      score,
    };
  }

  /** Updates the topic's confidence + lastPracticedAt after each submission. */
  private async touchTopic(slug: string, newScore: number, when: string) {
    // Naive running average — fine for v1. Replace with EWMA later.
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
      // DynamoDB rejects arithmetic on missing attributes; for the first
      // submission against a topic this falls through and we just set it.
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
