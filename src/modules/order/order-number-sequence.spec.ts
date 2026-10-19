import { InternalServerErrorException } from '@nestjs/common';

import { OrderCounterRepository } from '../../repositories/order-counter.repository';
import { OrderRepository } from '../../repositories/order.repository';
import { ORDER_NUMBER_COUNTER_KEY } from '../../schemas/order-counter.schema';
import { OrderNumberSequence } from './order-number-sequence';

type UpsertCall = [object, Array<{ $set: { sequence: unknown } }>, object];
const exec = <T>(value: T) => ({ exec: jest.fn().mockResolvedValue(value) });
const failing = (error: unknown) => ({
  exec: jest.fn().mockRejectedValue(error),
});

function createSequence(options: {
  counter: jest.Mock;
  legacyMax?: Array<{ sequence?: number }>;
}) {
  const orderModel = {
    aggregate: jest.fn().mockReturnValue(exec(options.legacyMax ?? [])),
  };
  const counterModel = { findOneAndUpdate: options.counter };
  return {
    sequence: new OrderNumberSequence(
      new OrderRepository(orderModel as never),
      new OrderCounterRepository(counterModel as never),
    ),
    orderModel,
  };
}

describe('OrderNumberSequence', () => {
  it('tăng counter hiện có và trả mã dạng #số', async () => {
    const counter = jest.fn().mockReturnValue(exec({ sequence: 1042 }));
    const { sequence, orderModel } = createSequence({ counter });

    await expect(sequence.next()).resolves.toBe('#1042');

    expect(counter).toHaveBeenCalledTimes(1);
    expect(orderModel.aggregate).not.toHaveBeenCalled();
  });

  it('seed counter từ mã đơn lớn nhất của dữ liệu cũ khi chưa có counter', async () => {
    const counter = jest
      .fn()
      .mockReturnValueOnce(exec(null))
      .mockReturnValueOnce(exec({ sequence: 1501 }));
    const { sequence } = createSequence({
      counter,
      legacyMax: [{ sequence: 1500 }],
    });

    await expect(sequence.next()).resolves.toBe('#1501');

    const [filter, pipeline, options] = counter.mock.calls[1] as UpsertCall;
    expect(filter).toEqual({ key: ORDER_NUMBER_COUNTER_KEY });
    expect(pipeline[0].$set.sequence).toEqual({
      $add: [{ $ifNull: ['$sequence', 1500] }, 1],
    });
    expect(options).toMatchObject({ upsert: true, updatePipeline: true });
  });

  it('bắt đầu từ #1001 khi chưa có đơn cũ nào', async () => {
    const counter = jest
      .fn()
      .mockReturnValueOnce(exec(null))
      .mockReturnValueOnce(exec({ sequence: 1001 }));
    const { sequence } = createSequence({ counter, legacyMax: [] });

    await expect(sequence.next()).resolves.toBe('#1001');
    expect((counter.mock.calls[1] as UpsertCall)[1][0].$set.sequence).toEqual({
      $add: [{ $ifNull: ['$sequence', 1000] }, 1],
    });
  });

  it('tăng lại counter do request khác vừa tạo khi upsert đụng khóa trùng', async () => {
    const counter = jest
      .fn()
      .mockReturnValueOnce(exec(null))
      .mockReturnValueOnce(failing({ code: 11000 }))
      .mockReturnValueOnce(exec({ sequence: 1002 }));
    const { sequence } = createSequence({ counter });

    await expect(sequence.next()).resolves.toBe('#1002');
    expect(counter).toHaveBeenCalledTimes(3);
  });

  it('ném lại các lỗi khác khi upsert counter thất bại', async () => {
    const counter = jest
      .fn()
      .mockReturnValueOnce(exec(null))
      .mockReturnValueOnce(failing(new Error('mongo down')));
    const { sequence } = createSequence({ counter });

    await expect(sequence.next()).rejects.toThrow('mongo down');
  });

  it.each([5, 1000, Number.NaN, undefined])(
    'từ chối số thứ tự không hợp lệ (%s)',
    async (value) => {
      const counter = jest.fn().mockReturnValue(exec({ sequence: value }));
      const { sequence } = createSequence({ counter });

      await expect(sequence.next()).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
    },
  );
});
