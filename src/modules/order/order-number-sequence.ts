import { InternalServerErrorException } from '@nestjs/common';

import { isDuplicateKeyError } from '../../common/utils/mongo-error.util';
import type { OrderCounterRepository } from '../../repositories/order-counter.repository';
import type { OrderRepository } from '../../repositories/order.repository';

const FIRST_SEQUENCE = 1000;

export class OrderNumberSequence {
  constructor(
    private readonly orders: OrderRepository,
    private readonly counters: OrderCounterRepository,
  ) {}

  /**
   * Cấp số đơn hàng bằng document counter. Khi nâng cấp từ dữ liệu cũ,
   * counter được seed từ orderNumber lớn nhất để tiếp tục dãy số đơn hàng.
   */
  async next(): Promise<string> {
    let counter = await this.counters.increment();
    if (!counter) {
      const seed = await this.readLegacySeed();
      try {
        counter = await this.counters.seedAndIncrement(seed);
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        counter = await this.counters.increment();
      }
    }

    const sequence = Number(counter?.sequence);
    if (!Number.isSafeInteger(sequence) || sequence < FIRST_SEQUENCE + 1) {
      throw new InternalServerErrorException(
        'Không thể cấp mã đơn hàng hợp lệ',
      );
    }
    return `#${sequence}`;
  }

  private async readLegacySeed(): Promise<number> {
    const sequence = Number(
      (await this.orders.maxLegacySequence()) ?? FIRST_SEQUENCE,
    );
    return Number.isSafeInteger(sequence) && sequence >= FIRST_SEQUENCE
      ? sequence
      : FIRST_SEQUENCE;
  }
}
