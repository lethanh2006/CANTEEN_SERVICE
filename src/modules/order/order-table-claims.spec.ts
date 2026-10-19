import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';

import { OrderRepository } from '../../repositories/order.repository';
import { TableRepository } from '../../repositories/table.repository';
import { OrderTableClaims } from './order-table-claims';

const exec = <T>(value: T) => ({ exec: jest.fn().mockResolvedValue(value) });
const failing = (error: unknown) => ({
  exec: jest.fn().mockRejectedValue(error),
});

function createClaims() {
  const tableModel = {
    findOneAndUpdate: jest.fn(),
    findById: jest.fn(),
    updateOne: jest.fn(),
  };
  const orderModel = { exists: jest.fn() };
  const logger = { error: jest.fn() };
  const claims = new OrderTableClaims(
    new OrderRepository(orderModel as never),
    new TableRepository(tableModel as never),
    logger as never,
  );
  return { claims, tableModel, orderModel, logger };
}

describe('OrderTableClaims', () => {
  const tableId = new Types.ObjectId();

  describe('claim', () => {
    it('chiếm bàn empty và ghi nhận bàn vừa chuyển từ empty', async () => {
      const { claims, tableModel } = createClaims();
      tableModel.findOneAndUpdate.mockReturnValue(exec({ status: 'empty' }));

      await expect(claims.claim(tableId.toHexString())).resolves.toEqual({
        tableId,
        transitionedFromEmpty: true,
      });
      expect(tableModel.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: tableId, status: { $in: ['empty', 'occupied'] } },
        { $set: { status: 'occupied' } },
        { new: false, runValidators: true },
      );
    });

    it('nhận thêm đơn trên bàn đang occupied mà không đánh dấu chuyển từ empty', async () => {
      const { claims, tableModel } = createClaims();
      tableModel.findOneAndUpdate.mockReturnValue(exec({ status: 'occupied' }));

      await expect(claims.claim(tableId.toHexString())).resolves.toMatchObject({
        transitionedFromEmpty: false,
      });
    });

    it('từ chối id sai định dạng trước khi chạm DB', async () => {
      const { claims, tableModel } = createClaims();

      await expect(claims.claim('khong-phai-object-id')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(tableModel.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it('báo không tìm thấy khi bàn không tồn tại', async () => {
      const { claims, tableModel } = createClaims();
      tableModel.findOneAndUpdate.mockReturnValue(exec(null));
      tableModel.findById.mockReturnValue(exec(null));

      await expect(claims.claim(tableId.toHexString())).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('từ chối bàn đang reserved và nêu trạng thái hiện tại', async () => {
      const { claims, tableModel } = createClaims();
      tableModel.findOneAndUpdate.mockReturnValue(exec(null));
      tableModel.findById.mockReturnValue(
        exec({ name: 'Bàn 3', status: 'reserved' }),
      );

      const result = claims.claim(tableId.toHexString());

      await expect(result).rejects.toBeInstanceOf(ConflictException);
      await expect(result).rejects.toThrow("'Bàn 3'");
      await expect(result).rejects.toThrow("'reserved'");
    });
  });

  describe('confirmOccupied', () => {
    it('đặt lại occupied cho bàn', async () => {
      const { claims, tableModel } = createClaims();
      tableModel.updateOne.mockReturnValue(exec({}));

      await claims.confirmOccupied(tableId);

      expect(tableModel.updateOne).toHaveBeenCalledWith(
        { _id: tableId },
        { $set: { status: 'occupied' } },
      );
    });

    it('chỉ ghi log khi bước best-effort này thất bại', async () => {
      const { claims, tableModel, logger } = createClaims();
      tableModel.updateOne.mockReturnValue(failing(new Error('mongo down')));

      await expect(claims.confirmOccupied(tableId)).resolves.toBeUndefined();
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining('mongo down'),
      );
    });
  });

  describe('release', () => {
    it('trả bàn về empty khi không còn đơn nào chưa tất toán', async () => {
      const { claims, tableModel, orderModel } = createClaims();
      orderModel.exists.mockReturnValue(exec(null));
      tableModel.updateOne.mockReturnValue(exec({}));

      await claims.release(tableId);

      expect(orderModel.exists).toHaveBeenCalledWith({
        tableId,
        status: { $ne: 'CANCELLED' },
        paymentStatus: { $ne: 'PAID' },
      });
      expect(tableModel.updateOne).toHaveBeenCalledWith(
        { _id: tableId, status: 'occupied' },
        { $set: { status: 'empty' } },
      );
    });

    it('giữ bàn occupied khi còn đơn chưa tất toán', async () => {
      const { claims, tableModel, orderModel } = createClaims();
      orderModel.exists.mockReturnValue(exec({ _id: 'other-order' }));

      await claims.release(tableId);

      expect(tableModel.updateOne).not.toHaveBeenCalled();
    });

    it('chỉ ghi log khi hoàn tác thất bại', async () => {
      const { claims, orderModel, logger } = createClaims();
      orderModel.exists.mockReturnValue(failing(new Error('mongo down')));

      await expect(claims.release(tableId)).resolves.toBeUndefined();
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining('mongo down'),
      );
    });
  });
});
