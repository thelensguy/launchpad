import { Module } from '@nestjs/common';
import { TopicsModule } from './topics/topics.module';
import { ModulesModule } from './modules/modules.module';
import { ProblemsModule } from './problems/problems.module';
import { AssessmentsModule } from './assessments/assessments.module';
import { GraphModule } from './graph/graph.module';

@Module({
  imports: [
    TopicsModule,
    ModulesModule,
    ProblemsModule,
    AssessmentsModule,
    GraphModule,
  ],
})
export class AppModule {}
