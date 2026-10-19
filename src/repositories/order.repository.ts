import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, QueryFilter, Types } from 'mongoose';

import { Order, OrderDocument } from '../schemas/order.schema';
import { findPage } from './page';

/** Đơn chưa tất toán: chưa hủy và chưa thu tiền. */
const UNSETTLED = {
  status: { $ne: 'CANCELLED' },
  paymentStatus: { $ne: 'PAID' },
} as const;

/** Toàn bộ truy vấn collection `orders`. */
@Injectable()
export class OrderRepository {
  constructor(
    @InjectModel(Order.name)
    private readonly model: Model<OrderDocument>,
  ) {}

  create(data: Partial<Order>) {
    return new this.model(data).save();
  }

  findById(id: string | Types.ObjectId) {
    return this.model.findById(id).exec();
  }

  /** Lịch sử đơn của một người, mới nhất trước. */
  listByUser(userId: Types.ObjectId) {
    return this.model.find({ userId }).sort({ createdAt: -1, _id: -1 }).exec();
  }

  page(filter: QueryFilter<OrderDocument>, page: number, limit: number) {
    return findPage(
      this.model,
      filter,
      { createdAt: -1, _id: -1 },
      page,
      limit,
    );
  }

  /** CREATED + PENDING -> CANCELLED; null nếu đơn đã đổi trạng thái giữa chừng. */
  cancel(
    id: Types.ObjectId,
    cancelledBy: Types.ObjectId,
    reason: string | undefined,
  ) {
    return this.model
      .findOneAndUpdate(
        { _id: id, status: 'CREATED', paymentStatus: 'PENDING' },
        {
          $set: {
            status: 'CANCELLED',
            cancelledAt: new Date(),
            cancelledBy,
            ...(reason ? { cancellationReason: reason } : {}),
          },
        },
        { new: true, runValidators: true },
      )
      .exec();
  }

  /** Thu tiền mặt cho đơn chưa hủy; null nếu đơn đã đổi trạng thái giữa chừng. */
  markCashPaid(id: Types.ObjectId, paidBy: Types.ObjectId) {
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          status: { $ne: 'CANCELLED' },
          paymentMethod: 'CASH',
          paymentStatus: 'PENDING',
        },
        {
          $set: {
            paymentStatus: 'PAID',
            status: 'COMPLETED',
            paidAt: new Date(),
            paidBy,
          },
        },
        { new: true, runValidators: true },
      )
      .exec();
  }

  /** Bàn của đơn; chỉ đọc nên không cần hydrate. */
  async tableIdOf(id: string | Types.ObjectId): Promise<Types.ObjectId | null> {
    const order = await this.model
      .findById(id)
      .select({ tableId: 1 })
      .lean<{ tableId?: Types.ObjectId }>()
      .exec();
    return order?.tableId ?? null;
  }

  async hasUnsettledAt(tableId: Types.ObjectId): Promise<boolean> {
    return Boolean(await this.model.exists({ tableId, ...UNSETTLED }).exec());
  }

  /** Số thứ tự lớn nhất trong các mã `#<số>` cũ; null nếu chưa có đơn nào. */
  async maxLegacySequence(): Promise<number | null> {
    const [result] = await this.model
      .aggregate<{ sequence?: number }>([
        { $match: { orderNumber: { $regex: '^#[0-9]+$' } } },
        {
          $project: {
            sequence: {
              $convert: {
                input: {
                  $substrBytes: [
                    '$orderNumber',
                    1,
                    { $subtract: [{ $strLenBytes: '$orderNumber' }, 1] },
                  ],
                },
                to: 'double',
                onError: 1000,
                onNull: 1000,
              },
            },
          },
        },
        { $group: { _id: null, sequence: { $max: '$sequence' } } },
      ])
      .exec();
    return result?.sequence ?? null;
  }
}
