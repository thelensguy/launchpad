import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { TopicsService } from './topics.service';

const LearnSchema = z.object({
  title: z.string().min(3).max(120),
  level: z.enum(['eli5', 'familiar', 'practitioner']).default('familiar'),
});

const NewProblemSchema = z.object({
  problemId: z.string(),
  currentScore: z.number().min(0).max(100),
  level: z.enum(['eli5', 'familiar', 'practitioner']).default('familiar'),
});

@Controller('topics')
export class TopicsController {
  constructor(private readonly topics: TopicsService) {}

  /** Kick off learning a new topic. Generates module + problems. */
  @Post('learn')
  async learn(@Body() body: unknown) {
    const { title, level } = LearnSchema.parse(body);
    return this.topics.learn(title, level);
  }

  @Get()
  async list() {
    return this.topics.list();
  }

  @Get(':slug')
  async detail(@Param('slug') slug: string) {
    return this.topics.detail(slug);
  }

  @Post(':slug/new-problem')
  async newProblem(@Param('slug') slug: string, @Body() body: unknown) {
    const { problemId, currentScore, level } = NewProblemSchema.parse(body);
    return this.topics.newProblem(slug, problemId, currentScore, level);
  }

  @Patch(':slug/archive')
  async archive(@Param('slug') slug: string) {
    return this.topics.archive(slug);
  }
}
