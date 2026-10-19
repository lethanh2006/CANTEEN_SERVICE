import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, QueryFilter, SortOrder, Types } from 'mongoose';

import { Table, TableDocument } from '../schemas/table.schema';
import { findPage } from './page';

/** Toàn bộ truy vấn collection `tables`. */
@Injectable()
export class TableRepository {
  constructor(
    @InjectModel(Table.name)
    private readonly model: Model<TableDocument>,
  ) {}

  findPage(
    filter: QueryFilter<TableDocument>,
    sort: Record<string, SortOrder>,
    page: number,
    limit: number,
  ) {
    return findPage(this.model, filter, sort, page, limit);
  }

  findById(id: string | Types.ObjectId) {
    return this.model.findById(id).exec();
  }

  async nameTaken(name: string, excludeId?: string): Promise<boolean> {
    return Boolean(
      await this.model
        .exists({ name, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })
        .exec(),
    );
  }

  create(data: Partial<Table>) {
    return new this.model(data).save();
  }

  save<D extends TableDocument>(table: D): Promise<D> {
    return table.save();
  }

  async remove(table: TableDocument): Promise<void> {
    await table.deleteOne();
  }

  /**
   * Chiếm bàn đang trống hoặc đang dùng. Trả về bản ghi TRƯỚC khi đổi để biết bàn có
   * vừa chuyển từ trống không; null nếu bàn không tồn tại hoặc đang giữ chỗ.
   */
  claim(id: Types.ObjectId) {
    return this.model
      .findOneAndUpdate(
        { _id: id, status: { $in: ['empty', 'occupied'] } },
        { $set: { status: 'occupied' } },
        { new: false, runValidators: true },
      )
      .exec();
  }

  async markOccupied(id: Types.ObjectId): Promise<void> {
    await this.model
      .updateOne({ _id: id }, { $set: { status: 'occupied' } })
      .exec();
  }

  /** Trả bàn về trống nếu nó đang occupied (không đụng bàn giữ chỗ). */
  async releaseIfOccupied(id: Types.ObjectId): Promise<void> {
    await this.model
      .updateOne({ _id: id, status: 'occupied' }, { $set: { status: 'empty' } })
      .exec();
  }

  /** Trả bàn về trống từ mọi trạng thái khác trống (đối soát sau tất toán). */
  async empty(id: Types.ObjectId): Promise<void> {
    await this.model
      .updateOne(
        { _id: id, status: { $ne: 'empty' } },
        { $set: { status: 'empty' } },
      )
      .exec();
  }

  /** Tạo các bàn chưa có (theo tên), không ghi đè bàn đã tồn tại. */
  async seedMissing(names: string[], capacity: number): Promise<void> {
    await this.model.bulkWrite(
      names.map((name) => ({
        updateOne: {
          filter: { name },
          update: { $setOnInsert: { name, capacity, status: 'empty' } },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  }
}
