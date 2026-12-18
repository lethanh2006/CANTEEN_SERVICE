import { Injectable } from '@nestjs/common';
import type { QueryFilter } from 'mongoose';

import { AppException } from '../../common/errors/app.exception';
import { isDuplicateKeyError } from '../../common/utils/mongo-error.util';
import { CategoryRepository } from '../../repositories/category.repository';
import { MenuItemRepository } from '../../repositories/menu-item.repository';
import type { CategoryDocument } from '../../schemas/category.schema';
import { CreateCategoryDto } from './dto/create-category.dto';
import { ListCategoriesQueryDto } from './dto/list-categories-query.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

const CATEGORY_SORT_FIELDS: readonly string[] = [
  'name',
  'displayOrder',
  'isActive',
  'createdAt',
  'updatedAt',
];

@Injectable()
export class CategoryService {
  constructor(
    private readonly categories: CategoryRepository,
    private readonly menuItems: MenuItemRepository,
  ) {}

  async findAll(query: ListCategoriesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const sortBy = query.sortBy ?? 'displayOrder';
    const sortOrder = query.sortOrder ?? 'asc';

    if (!CATEGORY_SORT_FIELDS.includes(sortBy)) {
      throw new AppException('SORT_FIELD_INVALID', {
        field: sortBy,
        allowed: CATEGORY_SORT_FIELDS,
      });
    }

    const filter = this.buildSearchFilter(query.q);
    const { rows: data, total } = await this.categories.findPage(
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

  async findOne(id: string): Promise<CategoryDocument> {
    const category = await this.categories.findById(id);
    if (!category) {
      throw new AppException('CATEGORY_NOT_FOUND', { id });
    }

    return category;
  }

  async create(dto: CreateCategoryDto): Promise<CategoryDocument> {
    const data = {
      ...dto,
      name: dto.name.trim(),
      description: dto.description.trim(),
    };
    await this.ensureUniqueName(data.name);

    try {
      return await this.categories.create(data);
    } catch (error: unknown) {
      this.rethrowPersistenceError(error);
    }
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryDocument> {
    const category = await this.findOne(id);
    const data = {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description.trim() }
        : {}),
      ...(dto.displayOrder !== undefined
        ? { displayOrder: dto.displayOrder }
        : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    };

    if (Object.keys(data).length === 0) {
      throw new AppException('UPDATE_EMPTY');
    }
    if (data.name !== undefined) {
      await this.ensureUniqueName(data.name, id);
    }

    try {
      category.set(data);
      return await this.categories.save(category);
    } catch (error: unknown) {
      this.rethrowPersistenceError(error);
    }
  }

  async delete(id: string): Promise<CategoryDocument> {
    const category = await this.findOne(id);
    if (await this.menuItems.categoryHasItems(category._id)) {
      throw new AppException('CATEGORY_IN_USE', { name: category.name });
    }

    await this.categories.remove(category);
    return category;
  }

  private buildSearchFilter(search?: string): QueryFilter<CategoryDocument> {
    const keyword = search?.trim();
    if (!keyword) {
      return {};
    }

    const safeKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return {
      $or: [
        { name: { $regex: safeKeyword, $options: 'i' } },
        { description: { $regex: safeKeyword, $options: 'i' } },
      ],
    };
  }

  private async ensureUniqueName(name: string, excludeId?: string) {
    if (await this.categories.nameTaken(name, excludeId)) {
      throw new AppException('CATEGORY_NAME_TAKEN', { name });
    }
  }

  private rethrowPersistenceError(error: unknown): never {
    if (isDuplicateKeyError(error)) {
      const field = Object.keys(error.keyPattern ?? {})[0] ?? 'dữ liệu';
      throw new AppException('CATEGORY_DUPLICATE', { field });
    }
    throw error;
  }
}
