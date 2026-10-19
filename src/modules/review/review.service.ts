import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { QueryFilter, Types, UpdateQuery } from 'mongoose';

import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { authenticatedUserId } from '../../common/utils/authenticated-user.util';
import { isDuplicateKeyError } from '../../common/utils/mongo-error.util';
import { OrderRepository } from '../../repositories/order.repository';
import { ReviewRepository } from '../../repositories/review.repository';
import type { Review, ReviewDocument } from '../../schemas/review.schema';
import {
  ListReviewsQueryDto,
  ReviewRangeQueryDto,
} from './dto/list-reviews-query.dto';
import { ReplyReviewDto } from './dto/reply-review.dto';
import { UpsertReviewDto } from './dto/upsert-review.dto';

/** Chủ đơn được đánh giá/sửa đánh giá trong khoảng này kể từ lúc thu tiền. */
export const REVIEW_WINDOW_DAYS = 7;
const REVIEW_WINDOW_MS = REVIEW_WINDOW_DAYS * 24 * 60 * 60 * 1000;
/** Giới hạn số đánh giá trả về cho "đánh giá của tôi". */
const MY_REVIEWS_LIMIT = 200;

export type ReviewSummary = {
  total: number;
  averageRating: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
  unanswered: number;
};

@Injectable()
export class ReviewService {
  constructor(
    private readonly reviews: ReviewRepository,
    private readonly orders: OrderRepository,
  ) {}

  /**
   * Chủ đơn tạo hoặc sửa đánh giá cho đơn đã thanh toán. Một đơn chỉ có một
   * đánh giá; sau khi căn tin phản hồi thì đánh giá bị khóa.
   */
  async upsertReview(
    orderId: string,
    dto: UpsertReviewDto,
    user: AuthenticatedUser,
  ): Promise<Review> {
    const userId = this.requireUserId(user);

    const order = await this.orders.findById(orderId);
    if (!order) {
      throw new NotFoundException(`Đơn hàng với ID '${orderId}' không tồn tại`);
    }
    if (!order.userId.equals(userId)) {
      throw new ForbiddenException('Bạn chỉ được đánh giá đơn hàng của mình');
    }
    if (order.status !== 'COMPLETED' || order.paymentStatus !== 'PAID') {
      throw new ConflictException('Chỉ đánh giá được đơn đã thanh toán');
    }
    const settledAt = order.paidAt ?? order.updatedAt;
    if (Date.now() - settledAt.getTime() > REVIEW_WINDOW_MS) {
      throw new ConflictException(
        `Đã quá ${REVIEW_WINDOW_DAYS} ngày kể từ khi thanh toán nên không thể đánh giá`,
      );
    }

    const comment = dto.comment?.trim();
    const update: UpdateQuery<ReviewDocument> = {
      $set: { rating: dto.rating, ...(comment ? { comment } : {}) },
      ...(comment ? {} : { $unset: { comment: '' } }),
      $setOnInsert: {
        orderNumber: order.orderNumber,
        userId,
        itemNames: order.items.map((item) => item.name),
      },
    };

    try {
      return await this.reviews.upsertForOrder(order._id, update);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          'Đánh giá đã được căn tin phản hồi nên không thể chỉnh sửa',
        );
      }
      throw error;
    }
  }

  /** Đánh giá của chính người dùng, mới nhất trước. */
  async getMyReviews(user: AuthenticatedUser): Promise<Review[]> {
    const userId = this.requireUserId(user);
    return await this.reviews.listByUser(userId, MY_REVIEWS_LIMIT);
  }

  /** Danh sách đánh giá cho màn quản trị, có lọc và phân trang. */
  async listReviews(query: ListReviewsQueryDto) {
    const filter = this.buildRangeFilter(query);
    if (query.rating !== undefined) filter.rating = query.rating;
    if (query.replied !== undefined) {
      filter.repliedAt = query.replied ? { $ne: null } : null;
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const { rows: reviews, total } = await this.reviews.page(
      filter,
      page,
      limit,
    );

    return {
      reviews,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /** Số đánh giá, điểm trung bình, phân bố theo sao và số đánh giá chưa phản hồi. */
  async getSummary(query: ReviewRangeQueryDto): Promise<ReviewSummary> {
    const filter = this.buildRangeFilter(query);
    const [groups, unanswered] = await Promise.all([
      this.reviews.countByRating(filter),
      this.reviews.countUnanswered(filter),
    ]);

    const distribution: ReviewSummary['distribution'] = {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    };
    let total = 0;
    let ratingSum = 0;
    for (const { _id: rating, count } of groups) {
      if (rating in distribution) {
        distribution[rating as keyof typeof distribution] = count;
        total += count;
        ratingSum += rating * count;
      }
    }

    return {
      total,
      averageRating: total ? Math.round((ratingSum / total) * 100) / 100 : 0,
      distribution,
      unanswered,
    };
  }

  /** Admin trả lời hoặc sửa phản hồi cho một đánh giá. */
  async replyToReview(
    id: string,
    dto: ReplyReviewDto,
    admin: AuthenticatedUser,
  ): Promise<Review> {
    const adminId = this.requireUserId(admin);
    const review = await this.reviews.reply(id, adminId, dto.message);
    if (!review) {
      throw new NotFoundException(`Đánh giá với ID '${id}' không tồn tại`);
    }
    return review;
  }

  private buildRangeFilter(
    query: ReviewRangeQueryDto,
  ): QueryFilter<ReviewDocument> {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from > to) {
      throw new BadRequestException(
        'Thời gian bắt đầu phải nhỏ hơn hoặc bằng thời gian kết thúc',
      );
    }

    const filter: QueryFilter<ReviewDocument> = {};
    if (from || to) {
      filter.createdAt = {
        ...(from ? { $gte: from } : {}),
        ...(to ? { $lte: to } : {}),
      };
    }
    return filter;
  }

  private requireUserId(user: AuthenticatedUser): Types.ObjectId {
    return new Types.ObjectId(authenticatedUserId(user));
  }
}
