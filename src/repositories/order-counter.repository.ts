import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';

import {
  ORDER_NUMBER_COUNTER_KEY,
  OrderCounter,
  OrderCounterDocument,
} from '../schemas/order-counter.schema';

/** Collection `counters`: bộ đếm cấp mã đơn hàng. */
@Injectable()
export class OrderCounterRepository {
  constructor(
    @InjectModel(OrderCounter.name)
    private readonly model: Model<OrderCounterDocument>,
  ) {}

  /** Tăng bộ đếm đã có; null nếu chưa được khởi tạo. */
  increment() {
    return this.model
      .findOneAndUpdate(
        { key: ORDER_NUMBER_COUNTER_KEY },
        { $inc: { sequence: 1 } },
        { new: true, runValidators: true },
      )
      .exec();
  }

  /** Tạo bộ đếm từ `seed` (mã lớn nhất của dữ liệu cũ) rồi tăng một bước. */
  seedAndIncrement(seed: number) {
    return this.model
      .findOneAndUpdate(
        { key: ORDER_NUMBER_COUNTER_KEY },
        [
          {
            $set: {
              key: ORDER_NUMBER_COUNTER_KEY,
              sequence: { $add: [{ $ifNull: ['$sequence', seed] }, 1] },
            },
          },
        ],
        { new: true, upsert: true, updatePipeline: true },
      )
      .exec();
  }
}
