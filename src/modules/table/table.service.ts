import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QueryFilter } from 'mongoose';

import { isDuplicateKeyError } from '../../common/utils/mongo-error.util';
import { TableRepository } from '../../repositories/table.repository';
import type { TableDocument } from '../../schemas/table.schema';
import { CreateTableDto } from './dto/create-table.dto';
import { ListTablesQueryDto } from './dto/list-tables-query.dto';
import { UpdateTableStatusDto } from './dto/update-table-status.dto';
import { UpdateTableDto } from './dto/update-table.dto';

const TABLE_SORT_FIELDS: readonly string[] = [
  'name',
  'capacity',
  'status',
  'createdAt',
  'updatedAt',
];

@Injectable()
export class TableService {
  constructor(private readonly tables: TableRepository) {}

  async findAll(query: ListTablesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const sortBy = query.sortBy ?? 'name';
    const sortOrder = query.sortOrder ?? 'asc';

    if (!TABLE_SORT_FIELDS.includes(sortBy)) {
      throw new BadRequestException(
        `Không hỗ trợ sắp xếp theo '${sortBy}'. Các trường hợp lệ: ${TABLE_SORT_FIELDS.join(', ')}`,
      );
    }

    const filter = this.buildSearchFilter(query.q);
    const { rows: data, total } = await this.tables.findPage(
      filter,
      { [sortBy]: sortOrder === 'asc' ? 1 : -1 },
      page,
      limit,
    );

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string): Promise<TableDocument> {
    const table = await this.tables.findById(id);
    if (!table) {
      throw new NotFoundException(`Bàn ăn với ID '${id}' không tồn tại`);
    }

    return table;
  }

  async create(dto: CreateTableDto): Promise<TableDocument> {
    const data = {
      ...dto,
      name: dto.name.trim(),
      status: 'empty',
    };
    await this.ensureUniqueName(data.name);

    try {
      return await this.tables.create(data);
    } catch (error: unknown) {
      this.rethrowPersistenceError(error);
    }
  }

  async update(id: string, dto: UpdateTableDto): Promise<TableDocument> {
    const table = await this.findOne(id);
    const data = {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
    };

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'Cần cung cấp ít nhất một trường để cập nhật',
      );
    }
    if (data.name !== undefined) {
      await this.ensureUniqueName(data.name, id);
    }

    try {
      table.set(data);
      return await this.tables.save(table);
    } catch (error: unknown) {
      this.rethrowPersistenceError(error);
    }
  }

  async delete(id: string): Promise<TableDocument> {
    const table = await this.findOne(id);
    if (table.status !== 'empty') {
      throw new ConflictException(
        `Không thể xóa bàn '${table.name}' khi trạng thái là '${table.status}'`,
      );
    }

    await this.tables.remove(table);
    return table;
  }

  /** Cập nhật trạng thái bàn ăn: trống, đang sử dụng hoặc đã đặt trước. */
  async updateTableStatus(
    id: string,
    dto: UpdateTableStatusDto,
  ): Promise<TableDocument> {
    const table = await this.findOne(id);
    table.status = dto.status;
    return await this.tables.save(table);
  }

  private buildSearchFilter(search?: string): QueryFilter<TableDocument> {
    const keyword = search?.trim();
    if (!keyword) {
      return {};
    }

    const safeKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return { name: { $regex: safeKeyword, $options: 'i' } };
  }

  private async ensureUniqueName(name: string, excludeId?: string) {
    if (await this.tables.nameTaken(name, excludeId)) {
      throw new ConflictException(`Bàn ăn có name '${name}' đã tồn tại`);
    }
  }

  private rethrowPersistenceError(error: unknown): never {
    if (isDuplicateKeyError(error)) {
      const field = Object.keys(error.keyPattern ?? {})[0] ?? 'dữ liệu';
      throw new ConflictException(`Bàn ăn có ${field} bị trùng`);
    }
    throw error;
  }
}
