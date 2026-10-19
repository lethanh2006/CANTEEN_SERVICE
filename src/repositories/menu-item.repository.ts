import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, QueryFilter, Types } from 'mongoose';

import { MenuItem, MenuItemDocument } from '../schemas/menu-item.schema';

/** Các trường đủ để tính tiền một dòng giỏ hàng. */
export type PricedMenuItem = Pick<
  MenuItem,
  'name' | 'price' | 'isAvailable' | 'categoryId' | 'options'
> & { _id: Types.ObjectId };

/** Toàn bộ truy vấn collection `menuitems`. */
@Injectable()
export class MenuItemRepository {
  constructor(
    @InjectModel(MenuItem.name)
    private readonly model: Model<MenuItemDocument>,
  ) {}

  /**
   * Món để tính tiền đơn hàng: chỉ lấy các trường giá, không hydrate vì dữ liệu này
   * chỉ để đọc (đường tạo đơn là đường nóng nhất lúc cao điểm).
   */
  findForPricing(ids: Types.ObjectId[]): Promise<PricedMenuItem[]> {
    return this.model
      .find({ _id: { $in: ids } })
      .select('name price isAvailable categoryId options')
      .lean<PricedMenuItem[]>()
      .exec();
  }

  search(filter: QueryFilter<MenuItemDocument>) {
    return this.model.find(filter).sort({ name: 1 }).exec();
  }

  listAvailableInCategories(categoryIds: Types.ObjectId[]) {
    return this.model
      .find({ categoryId: { $in: categoryIds }, isAvailable: true })
      .exec();
  }

  listAll() {
    return this.model.find({}).sort({ name: 1 }).exec();
  }

  findById(id: string) {
    return this.model.findById(id).exec();
  }

  async nameTaken(name: string): Promise<boolean> {
    return Boolean(await this.model.exists({ name }).exec());
  }

  async categoryHasItems(categoryId: Types.ObjectId): Promise<boolean> {
    return Boolean(await this.model.exists({ categoryId }).exec());
  }

  create(data: Partial<MenuItem>) {
    return new this.model(data).save();
  }

  save<D extends MenuItemDocument>(item: D): Promise<D> {
    return item.save();
  }

  /** Dựng lại món từ ảnh chụp lịch sử (hoàn tác / làm lại) và lưu. */
  async restore(data: Record<string, unknown>) {
    const item = new this.model(data);
    await item.save();
    return item;
  }

  async deleteById(id: string): Promise<void> {
    await this.model.findByIdAndDelete(id).exec();
  }
}
