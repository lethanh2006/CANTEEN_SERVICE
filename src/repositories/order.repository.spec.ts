import { type Model, Types } from 'mongoose';

import type { OrderDocument } from '../schemas/order.schema';
import { OrderRepository } from './order.repository';

const exec = <T>(value: T) => ({ exec: jest.fn().mockResolvedValue(value) });

describe('OrderRepository', () => {
  const id = new Types.ObjectId();
  const actor = new Types.ObjectId();

  function setup(model: Record<string, jest.Mock>) {
    return new OrderRepository(model as unknown as Model<OrderDocument>);
  }

  it('hủy chỉ đơn CREATED chưa thanh toán và ghi lý do nếu có', async () => {
    const model = { findOneAndUpdate: jest.fn(() => exec({})) };

    await setup(model).cancel(id, actor, 'Khách đổi món');

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: id, status: 'CREATED', paymentStatus: 'PENDING' },
      {
        $set: expect.objectContaining({
          status: 'CANCELLED',
          cancelledBy: actor,
          cancellationReason: 'Khách đổi món',
        }) as unknown,
      },
      { new: true, runValidators: true },
    );
  });

  it('hủy không lý do thì không ghi cancellationReason', async () => {
    const model = { findOneAndUpdate: jest.fn(() => exec({})) };

    await setup(model).cancel(id, actor, undefined);

    const update = (model.findOneAndUpdate.mock.calls[0] as unknown[])[1] as {
      $set: Record<string, unknown>;
    };
    expect(update.$set).not.toHaveProperty('cancellationReason');
  });

  it('thu tiền mặt chỉ đơn chưa hủy và đang chờ thanh toán', async () => {
    const model = { findOneAndUpdate: jest.fn(() => exec({})) };

    await setup(model).markCashPaid(id, actor);

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: id,
        status: { $ne: 'CANCELLED' },
        paymentMethod: 'CASH',
        paymentStatus: 'PENDING',
      },
      {
        $set: expect.objectContaining({
          paymentStatus: 'PAID',
          status: 'COMPLETED',
          paidBy: actor,
        }) as unknown,
      },
      { new: true, runValidators: true },
    );
  });

  it('chỉ đọc tableId của đơn, không hydrate', async () => {
    const tableId = new Types.ObjectId();
    const lean = jest.fn(() => exec({ tableId }));
    const select = jest.fn(() => ({ lean }));
    const model = { findById: jest.fn(() => ({ select })) };

    await expect(setup(model).tableIdOf(id)).resolves.toBe(tableId);

    expect(select).toHaveBeenCalledWith({ tableId: 1 });
  });

  it('đơn không tồn tại thì không có tableId', async () => {
    const model = {
      findById: jest.fn(() => ({
        select: () => ({ lean: () => exec(null) }),
      })),
    };

    await expect(setup(model).tableIdOf(id)).resolves.toBeNull();
  });

  it('đơn chưa tất toán là đơn chưa hủy và chưa thu tiền', async () => {
    const tableId = new Types.ObjectId();
    const model = { exists: jest.fn(() => exec({ _id: id })) };

    await expect(setup(model).hasUnsettledAt(tableId)).resolves.toBe(true);

    expect(model.exists).toHaveBeenCalledWith({
      tableId,
      status: { $ne: 'CANCELLED' },
      paymentStatus: { $ne: 'PAID' },
    });
  });

  it('chưa có đơn cũ nào thì không có số thứ tự để seed', async () => {
    const model = { aggregate: jest.fn(() => exec([])) };

    await expect(setup(model).maxLegacySequence()).resolves.toBeNull();
  });
});
