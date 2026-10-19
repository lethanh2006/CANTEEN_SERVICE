import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { Authenticated, Roles } from '../../common/decorators/access.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import { type AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import {
  ListReviewsQueryDto,
  ReviewRangeQueryDto,
} from './dto/list-reviews-query.dto';
import { ReplyReviewDto } from './dto/reply-review.dto';
import { UpsertReviewDto } from './dto/upsert-review.dto';
import { ReviewService } from './review.service';

/** Đánh giá đơn đã thanh toán: chủ đơn đánh giá và xem lại; ADMIN xem thống kê và phản hồi. */
@Controller('api/canteen')
@UseGuards(RolesGuard)
export class ReviewController {
  constructor(private readonly reviewService: ReviewService) {}

  /** Chủ đơn tạo hoặc sửa đánh giá cho đơn đã thanh toán. */
  @Put('orders/:id/review')
  @Authenticated()
  upsertReview(
    @Param('id', new ParseObjectIdPipe('ID đơn hàng')) id: string,
    @Body() dto: UpsertReviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewService.upsertReview(id, dto, user);
  }

  @Get('reviews/my')
  @Authenticated()
  getMyReviews(@CurrentUser() user: AuthenticatedUser) {
    return this.reviewService.getMyReviews(user);
  }

  @Get('reviews/summary')
  @Roles(Role.ADMIN)
  getSummary(@Query() query: ReviewRangeQueryDto) {
    return this.reviewService.getSummary(query);
  }

  @Get('reviews')
  @Roles(Role.ADMIN)
  listReviews(@Query() query: ListReviewsQueryDto) {
    return this.reviewService.listReviews(query);
  }

  /** Admin phản hồi hoặc sửa phản hồi đánh giá. */
  @Patch('reviews/:id/reply')
  @Roles(Role.ADMIN)
  replyToReview(
    @Param('id', new ParseObjectIdPipe('ID đánh giá')) id: string,
    @Body() dto: ReplyReviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewService.replyToReview(id, dto, user);
  }
}
