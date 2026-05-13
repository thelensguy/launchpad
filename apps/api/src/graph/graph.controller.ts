import { Body, Controller, Get, Post } from '@nestjs/common';
import { z } from 'zod';
import { GraphService } from './graph.service';

const SuggestSchema = z.object({
  topicSlug: z.string(),
});

@Controller('graph')
export class GraphController {
  constructor(private readonly graph: GraphService) {}

  @Get()
  async get() {
    return this.graph.getState();
  }

  /**
   * Asks the AI to suggest 3-5 topics adjacent to the given one,
   * with awareness of what the user already has in their graph.
   */
  @Post('suggest-next')
  async suggestNext(@Body() body: unknown) {
    const { topicSlug } = SuggestSchema.parse(body);
    return this.graph.suggestNext(topicSlug);
  }
}
