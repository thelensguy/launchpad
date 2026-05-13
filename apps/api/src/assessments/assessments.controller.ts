import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { AssessmentsService } from './assessments.service';

const SubmitSchema = z.object({
  topicSlug: z.string(),
  problemId: z.string(),
  solution: z.string().min(1),
});

@Controller('submissions')
export class AssessmentsController {
  constructor(private readonly assessments: AssessmentsService) {}

  @Post()
  async submit(@Body() body: unknown) {
    const input = SubmitSchema.parse(body);
    return this.assessments.submit(input);
  }

  @Get('by-topic/:slug')
  async byTopic(@Param('slug') slug: string) {
    return this.assessments.listByTopic(slug);
  }
}
