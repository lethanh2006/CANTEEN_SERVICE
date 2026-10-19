import { type Model, Types } from 'mongoose';

import type { MenuItemDocument } from '../schemas/menu-item.schema';
import { MenuItemRepository } from './menu-item.repository';

describe('MenuItemRepository', () => {
  it('đọc món để tính tiền chỉ với các trường giá và không hydrate', async () => {
    const ids = [new Types.ObjectId()];
    const rows = [{ _id: ids[0], name: 'Cơm', price: 35_000 }];
    const exec = jest.fn().mockResolvedValue(rows);
    const lean = jest.fn(() => ({ exec }));
    const select = jest.fn(() => ({ lean }));
    const model = { find: jest.fn(() => ({ select })) };
    const repository = new MenuItemRepository(
      model as unknown as Model<MenuItemDocument>,
    );

    await expect(repository.findForPricing(ids)).resolves.toBe(rows);

    expect(model.find).toHaveBeenCalledWith({ _id: { $in: ids } });
    expect(select).toHaveBeenCalledWith(
      'name price isAvailable categoryId options',
    );
  });
});
