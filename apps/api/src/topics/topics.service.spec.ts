// Example test — extend this pattern for the other services.
// Run with: npm run test -w apps/api

import { ModulesService } from '../modules/modules.service';
import { ProblemsService } from '../problems/problems.service';

describe('ModulesService (mocked AI)', () => {
  it('returns markdown content that includes the topic title', async () => {
    const svc = new ModulesService();
    const result = await svc.generate('aws-lambda', 'AWS Lambda');
    expect(result.content).toContain('AWS Lambda');
    expect(result.topicSlug).toBe('aws-lambda');
  });
});

describe('ProblemsService (mocked AI)', () => {
  it('generates 3 problems at varied difficulty', async () => {
    const svc = new ProblemsService();
    const problems = await svc.generate('aws-lambda', 'AWS Lambda');
    expect(problems).toHaveLength(3);
    expect(problems.map((p) => p.difficulty).sort()).toEqual([
      'advanced',
      'beginner',
      'intermediate',
    ]);
  });
});
