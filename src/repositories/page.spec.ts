import type { Model } from 'mongoose';

import { findPage } from './page';

function fakeModel(rows: unknown[], total: number) {
  const exec = jest.fn().mockResolvedValue(rows);
  const limit = jest.fn().mockReturnValue({ exec });
  const skip = jest.fn().mockReturnValue({ limit });
  const sort = jest.fn().mockReturnValue({ skip });
  const model = {
    find: jest.fn().mockReturnValue({ sort }),
    countDocuments: jest
      .fn()
      .mockReturnValue({ exec: jest.fn().mockResolvedValue(total) }),
  };
  return {
    model: model as unknown as Model<never>,
    mocks: { sort, skip, limit },
    raw: model,
  };
}

describe('findPage', () => {
  it('bỏ qua đúng số dòng của các trang trước và giới hạn theo limit', async () => {
    const { model, mocks, raw } = fakeModel([{ _id: 1 }], 41);

    await expect(
      findPage(model, { status: 'CREATED' }, { createdAt: -1 }, 3, 20),
    ).resolves.toEqual({ rows: [{ _id: 1 }], total: 41 });

    expect(raw.find).toHaveBeenCalledWith({ status: 'CREATED' });
    expect(mocks.sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(mocks.skip).toHaveBeenCalledWith(40);
    expect(mocks.limit).toHaveBeenCalledWith(20);
  });

  it('đếm có lọc thì không ép hint', async () => {
    const { model, raw } = fakeModel([], 0);

    await findPage(model, { rating: 5 }, { _id: 1 }, 1, 10);

    expect(raw.countDocuments).toHaveBeenCalledWith({ rating: 5 }, {});
  });

  it('đếm không lọc phải đi qua index _id để không quét cả collection', async () => {
    const { model, raw } = fakeModel([], 0);

    await findPage(model, {}, { _id: 1 }, 1, 10);

    expect(raw.countDocuments).toHaveBeenCalledWith({}, { hint: '_id_' });
  });
});
