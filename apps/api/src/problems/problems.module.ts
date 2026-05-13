import { Module } from '@nestjs/common';
import { ProblemsService } from './problems.service';

@Module({
  providers: [ProblemsService],
  exports: [ProblemsService],
})
export class ProblemsModule {}
