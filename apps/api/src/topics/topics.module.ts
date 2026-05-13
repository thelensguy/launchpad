import { Module } from '@nestjs/common';
import { TopicsController } from './topics.controller';
import { TopicsService } from './topics.service';
import { ModulesModule } from '../modules/modules.module';
import { ProblemsModule } from '../problems/problems.module';

@Module({
  imports: [ModulesModule, ProblemsModule],
  controllers: [TopicsController],
  providers: [TopicsService],
  exports: [TopicsService],
})
export class TopicsModule {}
