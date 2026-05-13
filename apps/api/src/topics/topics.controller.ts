import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { TopicsService } from './topics.service';

const LearnSchema = z.object({
  title: z.string().min(3).max(120),
});

@Controller('topics')
export class TopicsController {
  constructor(private readonly topics: TopicsService) {}

  /** Kick off learning a new topic. Generates module + problems. */
  @Post('learn')
  async learn(@Body() body: unknown) {
    const { title } = LearnSchema.parse(body);
    return this.topics.learn(title);
  }

  @Get()
  async list() {
    return this.topics.list();
  }

  @Get(':slug')
  async detail(@Param('slug') slug: string) {
    return this.topics.detail(slug);
  }
}
