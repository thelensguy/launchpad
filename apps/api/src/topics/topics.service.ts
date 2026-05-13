import { Injectable } from '@nestjs/common';
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import slugify from 'slugify';
import {
  ddb,
  TABLE_NAME,
  userPK,
  topicSK,
  moduleSK,
  problemSK,
} from '../common/dynamo';
import { ModulesService } from '../modules/modules.service';
import { ProblemsService } from '../problems/problems.service';
import type { Topic, Module, Problem, KnowledgeLevel } from '@launchpad/shared-types';

@Injectable()
export class TopicsService {
  constructor(
    private readonly modules: ModulesService,
    private readonly problems: ProblemsService,
  ) {}

  /**
   * Learn a new topic — generates a module and practice problems.
   *
   * Phase 1: synchronous, mocked AI. Whole thing returns in ~2s.
   * Phase 3: async — write the topic with status='generating', enqueue
   *          module + problem generation to SQS, return immediately. A
   *          worker Lambda fills in the content.
   */
  async learn(title: string, level: KnowledgeLevel = 'familiar'): Promise<{
    topic: Topic;
    module: Module;
    problems: Problem[];
  }> {
    const slug = slugify(title, { lower: true, strict: true });
    const now = new Date().toISOString();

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

    await ddb.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: { PK: userPK(), SK: topicSK(slug), ...topic },
      }),
    );

    const [module, problems] = await Promise.all([
      this.modules.generate(slug, title, level),
      this.problems.generate(slug, title, level),
    ]);

    return { topic, module, problems };
  }

  async list(): Promise<Topic[]> {
    const res = await ddb.send(
      new QueryCommand({
        TableName: TABLE_NAME,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': userPK(),
          ':prefix': 'TOPIC#',
        },
      }),
    );
    return ((res.Items ?? []) as Topic[]).filter((t) => t.status !== 'archived');
  }

  async newProblem(
    slug: string,
    problemId: string,
    currentScore: number,
    level: KnowledgeLevel = 'familiar',
  ): Promise<Problem> {
    return this.problems.generateReplacement(slug, problemId, currentScore, level);
  }

  async archive(slug: string): Promise<{ slug: string; status: 'archived' }> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: userPK(), SK: topicSK(slug) },
        UpdateExpression: 'SET #st = :archived',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: { ':archived': 'archived' },
      }),
    );
    return { slug, status: 'archived' };
  }

  async detail(slug: string): Promise<{
    topic: Topic | null;
    module: Module | null;
    problems: Problem[];
  }> {
    const [topicRes, moduleRes, problemsRes] = await Promise.all([
      ddb.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { PK: userPK(), SK: topicSK(slug) },
        }),
      ),
      ddb.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { PK: userPK(), SK: moduleSK(slug) },
        }),
      ),
      ddb.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          ExpressionAttributeValues: {
            ':pk': userPK(),
            ':prefix': `PROBLEM#${slug}#`,
          },
        }),
      ),
    ]);

    return {
      topic: (topicRes.Item as Topic) ?? null,
      module: (moduleRes.Item as Module) ?? null,
      problems: (problemsRes.Items ?? []) as Problem[],
    };
  }
}
