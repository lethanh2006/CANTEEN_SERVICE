import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, QueryFilter, Types, UpdateQuery } from 'mongoose';

import { Review, ReviewDocument } from '../schemas/review.schema';
import { findPage } from './page';

/** Toàn bộ truy vấn collection `reviews`. */
@Injectable()
export class ReviewRepository {
  constructor(
    @InjectModel(Review.name)
    private readonly model: Model<ReviewDocument>,
  ) {}

  /**
   * Tạo hoặc sửa đánh giá của đơn. `repliedAt: null` chặn ghi đè khi admin vừa phản
   * hồi: lúc đó upsert chạm unique index `orderId` và ném lỗi trùng khóa.
   */
  upsertForOrder(orderId: Types.ObjectId, update: UpdateQuery<ReviewDocument>) {
    return this.model
      .findOneAndUpdate({ orderId, repliedAt: null }, update, {
        new: true,
        upsert: true,
        runValidators: true,
      })
      .orFail()
      .exec();
  }

  /** Đánh giá của một người, mới nhất trước, có giới hạn. */
  listByUser(userId: Types.ObjectId, limit: number) {
    return this.model
      .find({ userId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .exec();
  }

  page(filter: QueryFilter<ReviewDocument>, page: number, limit: number) {
    return findPage(
      this.model,
      filter,
      { createdAt: -1, _id: -1 },
      page,
      limit,
    );
  }

  /** Số đánh giá theo từng mức sao trong bộ lọc. */
  countByRating(filter: QueryFilter<ReviewDocument>) {
    return this.model
      .aggregate<{
        _id: number;
        count: number;
      }>([
        { $match: filter },
        { $group: { _id: '$rating', count: { $sum: 1 } } },
      ])
      .exec();
  }

  countUnanswered(filter: QueryFilter<ReviewDocument>) {
    return this.model.countDocuments({ ...filter, repliedAt: null }).exec();
  }

  reply(id: string, adminId: Types.ObjectId, message: string) {
    return this.model
      .findByIdAndUpdate(
        id,
        {
          $set: {
            replyMessage: message,
            repliedAt: new Date(),
            repliedBy: adminId,
          },
        },
        { new: true, runValidators: true },
      )
      .exec();
  }
}
