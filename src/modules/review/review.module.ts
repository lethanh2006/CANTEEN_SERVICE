import { Module } from '@nestjs/common';

import { RepositoriesModule } from '../../repositories/repositories.module';
import { ReviewController } from './review.controller';
import { ReviewService } from './review.service';

@Module({
  imports: [RepositoriesModule],
  controllers: [ReviewController],
  providers: [ReviewService],
})
export class ReviewModule {}
