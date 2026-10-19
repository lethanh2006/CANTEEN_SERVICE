import type { Model, QueryFilter, SortOrder } from 'mongoose';

/**
 * Một trang kèm tổng số dòng khớp bộ lọc. Đếm không lọc phải đi qua index `_id`,
 * nếu không Mongo sẽ quét cả collection chỉ để lấy tổng.
 */
export async function findPage<T>(
  model: Model<T>,
  filter: QueryFilter<T>,
  sort: Record<string, SortOrder>,
  page: number,
  limit: number,
) {
  const [rows, total] = await Promise.all([
    model
      .find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .exec(),
    model
      .countDocuments(
        filter,
        Object.keys(filter).length === 0 ? { hint: '_id_' } : {},
      )
      .exec(),
  ]);
  return { rows, total };
}
