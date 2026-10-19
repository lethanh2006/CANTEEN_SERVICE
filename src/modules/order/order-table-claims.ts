import {
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';

import { toError } from '../../common/utils/error.util';
import type { OrderRepository } from '../../repositories/order.repository';
import type { TableRepository } from '../../repositories/table.repository';

export type OrderTableClaim = {
  tableId: Types.ObjectId;
  transitionedFromEmpty: boolean;
};

/**
 * Chiếm bàn cho đơn mới và trả lại nếu đơn không được lưu. Ghi log qua logger của
 * nơi gọi để các dòng log giữ nguyên ngữ cảnh `OrderService`.
 */
export class OrderTableClaims {
  constructor(
    private readonly orders: OrderRepository,
    private readonly tables: TableRepository,
    private readonly logger: Logger,
  ) {}

  /**
   * Bàn empty hoặc occupied đều nhận thêm đơn. Trạng thái reserved bị giữ lại
   * vì hệ thống chưa có thông tin chủ đặt bàn để xác thực quyền sử dụng.
   */
  async claim(tableId: string): Promise<OrderTableClaim> {
    if (!Types.ObjectId.isValid(tableId)) {
      throw new BadRequestException('ID bàn ăn không đúng định dạng ObjectId');
    }
    const objectId = new Types.ObjectId(tableId);
    const previous = await this.tables.claim(objectId);
    if (previous) {
      return {
        tableId: objectId,
        transitionedFromEmpty: previous.status === 'empty',
      };
    }

    const existing = await this.tables.findById(objectId);
    if (!existing) {
      throw new NotFoundException(`Bàn ăn với ID '${tableId}' không tồn tại`);
    }
    throw new ConflictException(
      `Bàn '${existing.name}' đang ở trạng thái '${existing.status}' và không thể nhận đơn`,
    );
  }

  /**
   * Sau khi lưu đơn, xác nhận lại occupied để khép cửa sổ race với một request
   * tạo đơn khác đang rollback. Lỗi ở bước best-effort này không làm client tạo
   * trùng đơn đã được lưu thành công.
   */
  async confirmOccupied(tableId: Types.ObjectId): Promise<void> {
    try {
      await this.tables.markOccupied(tableId);
    } catch (error) {
      this.logger.error(
        `Không thể xác nhận trạng thái occupied cho bàn ${tableId.toString()}: ${toError(error).message}`,
      );
    }
  }

  /**
   * Chỉ hoàn tác bàn do request hiện tại chuyển từ empty. Nếu save có kết quả
   * không chắc chắn hoặc đã có đơn khác cùng bàn, dữ liệu Order là nguồn quyết
   * định và bàn vẫn giữ occupied.
   */
  async release(tableId: Types.ObjectId): Promise<void> {
    try {
      if (await this.orders.hasUnsettledAt(tableId)) return;
      await this.tables.releaseIfOccupied(tableId);
    } catch (error) {
      this.logger.error(
        `Không thể hoàn tác trạng thái bàn ${tableId.toString()}: ${toError(error).message}`,
      );
    }
  }
}
