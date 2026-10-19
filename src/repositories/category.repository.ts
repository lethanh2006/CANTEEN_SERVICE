import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, QueryFilter, SortOrder, Types } from 'mongoose';

import { Category, CategoryDocument } from '../schemas/category.schema';
import { findPage } from './page';

/** Toàn bộ truy vấn collection `categories`. */
@Injectable()
export class CategoryRepository {
  constructor(
    @InjectModel(Category.name)
    private readonly model: Model<CategoryDocument>,
  ) {}

  findPage(
    filter: QueryFilter<CategoryDocument>,
    sort: Record<string, SortOrder>,
    page: number,
    limit: number,
  ) {
    return findPage(this.model, filter, sort, page, limit);
  }

  findById(id: string) {
    return this.model.findById(id).exec();
  }

  /** Danh mục đang bán, theo thứ tự hiển thị của menu công khai. */
  listActive() {
    return this.model.find({ isActive: true }).sort({ displayOrder: 1 }).exec();
  }

  /** Mọi danh mục kể cả đang ẩn, cho màn quản trị. */
  listAll() {
    return this.model.find({}).sort({ displayOrder: 1, name: 1 }).exec();
  }

  /** Id các danh mục đang bán; `among` thu hẹp phạm vi kiểm tra. */
  activeIds(among?: Types.ObjectId[]) {
    return this.model
      .distinct('_id', {
        ...(among ? { _id: { $in: among } } : {}),
        isActive: true,
      })
      .exec();
  }

  async exists(id: string): Promise<boolean> {
    return Boolean(await this.model.exists({ _id: id }).exec());
  }

  async nameTaken(name: string, excludeId?: string): Promise<boolean> {
    return Boolean(
      await this.model
        .exists({ name, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })
        .exec(),
    );
  }

  create(data: Partial<Category>) {
    return new this.model(data).save();
  }

  save<D extends CategoryDocument>(category: D): Promise<D> {
    return category.save();
  }

  async remove(category: CategoryDocument): Promise<void> {
    await category.deleteOne();
  }
}
