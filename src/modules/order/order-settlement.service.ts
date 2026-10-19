import { Injectable } from '@nestjs/common';
import type { Types } from 'mongoose';

import { OrderRepository } from '../../repositories/order.repository';
import { TableRepository } from '../../repositories/table.repository';

/**
 * Đối soát trạng thái bàn từ dữ liệu Order mới nhất trong MongoDB.
 *
 * Cả luồng thu tiền mặt và hủy đơn đều gọi hàm này. Bàn chỉ
 * được giải phóng khi không còn đơn chưa tất toán nào cùng bàn.
 */
@Injectable()
export class OrderSettlementService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly tables: TableRepository,
  ) {}

  async reconcileTableForOrder(
    orderId: string | Types.ObjectId,
  ): Promise<void> {
    const tableId = await this.orders.tableIdOf(orderId);
    if (!tableId) return;
    if (await this.orders.hasUnsettledAt(tableId)) return;
    await this.tables.empty(tableId);
  }
}
