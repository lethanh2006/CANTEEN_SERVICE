import { type Model, Types } from 'mongoose';

import type { TableDocument } from '../schemas/table.schema';
import { TableRepository } from './table.repository';

const exec = <T>(value: T) => ({ exec: jest.fn().mockResolvedValue(value) });

describe('TableRepository', () => {
  const id = new Types.ObjectId();

  function setup(model: Record<string, jest.Mock>) {
    return new TableRepository(model as unknown as Model<TableDocument>);
  }

  it('chiếm bàn trống hoặc đang dùng và trả về bản ghi trước khi đổi', async () => {
    const model = {
      findOneAndUpdate: jest.fn(() => exec({ status: 'empty' })),
    };

    await expect(setup(model).claim(id)).resolves.toEqual({ status: 'empty' });

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: id, status: { $in: ['empty', 'occupied'] } },
      { $set: { status: 'occupied' } },
      { new: false, runValidators: true },
    );
  });

  it('chỉ trả bàn về trống khi nó đang occupied', async () => {
    const model = { updateOne: jest.fn(() => exec({})) };

    await setup(model).releaseIfOccupied(id);

    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: id, status: 'occupied' },
      { $set: { status: 'empty' } },
    );
  });

  it('đối soát sau tất toán đưa bàn về trống từ mọi trạng thái khác trống', async () => {
    const model = { updateOne: jest.fn(() => exec({})) };

    await setup(model).empty(id);

    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: id, status: { $ne: 'empty' } },
      { $set: { status: 'empty' } },
    );
  });

  it('tạo bàn còn thiếu theo tên mà không ghi đè bàn có sẵn', async () => {
    const model = { bulkWrite: jest.fn().mockResolvedValue({}) };

    await setup(model).seedMissing(['Bàn 01', 'Bàn 02'], 4);

    expect(model.bulkWrite).toHaveBeenCalledWith(
      [
        {
          updateOne: {
            filter: { name: 'Bàn 01' },
            update: {
              $setOnInsert: { name: 'Bàn 01', capacity: 4, status: 'empty' },
            },
            upsert: true,
          },
        },
        {
          updateOne: {
            filter: { name: 'Bàn 02' },
            update: {
              $setOnInsert: { name: 'Bàn 02', capacity: 4, status: 'empty' },
            },
            upsert: true,
          },
        },
      ],
      { ordered: false },
    );
  });

  it('kiểm tra trùng tên bỏ qua chính bàn đang sửa', async () => {
    const model = { exists: jest.fn(() => exec(null)) };

    await expect(setup(model).nameTaken('Bàn 03', 'abc')).resolves.toBe(false);

    expect(model.exists).toHaveBeenCalledWith({
      name: 'Bàn 03',
      _id: { $ne: 'abc' },
    });
  });
});
