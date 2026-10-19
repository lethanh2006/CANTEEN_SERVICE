import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';

import { CategoryRepository } from '../../repositories/category.repository';
import { MenuItemRepository } from '../../repositories/menu-item.repository';
import type { Category } from '../../schemas/category.schema';
import type {
  MenuItem,
  MenuItemDocument,
} from '../../schemas/menu-item.schema';
import { CreateMenuItemDto } from './dto/create-menu-item.dto';
import { UpdateMenuItemDto } from './dto/update-menu-item.dto';
import { MenuHistoryManager } from './undo-stack';

@Injectable()
export class MenuService {
  constructor(
    private readonly categories: CategoryRepository,
    private readonly menuItems: MenuItemRepository,
    private readonly menuHistoryManager: MenuHistoryManager,
  ) {}

  /** Tìm trực tiếp trong MongoDB để không phải đồng bộ chỉ mục trong RAM. */
  async searchMenuItems(query: string): Promise<MenuItem[]> {
    const keyword = query?.trim();
    const activeCategoryIds = await this.categories.activeIds();
    if (activeCategoryIds.length === 0) return [];
    const filter: Record<string, unknown> = {
      isAvailable: true,
      categoryId: { $in: activeCategoryIds },
    };
    if (keyword) {
      filter.name = {
        $regex: keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        $options: 'i',
      };
    }

    return await this.menuItems.search(filter);
  }

  async getMenu(): Promise<any[]> {
    const categories = await this.categories.listActive();

    if (categories.length === 0) return [];

    const menuItems = await this.menuItems.listAvailableInCategories(
      categories.map((category) => category._id),
    );

    // Nhóm một lần thay vì duyệt lại toàn bộ món cho từng danh mục.
    const itemsByCategory = new Map<string, MenuItemDocument[]>();
    for (const item of menuItems) {
      const categoryId = item.categoryId.toString();
      const items = itemsByCategory.get(categoryId);
      if (items) items.push(item);
      else itemsByCategory.set(categoryId, [item]);
    }

    return categories.map((category) => ({
      category,
      items: itemsByCategory.get(category._id.toString()) ?? [],
    }));
  }

  async getAdminMenu(): Promise<{
    categories: Category[];
    items: MenuItem[];
  }> {
    const [categories, items] = await Promise.all([
      this.categories.listAll(),
      this.menuItems.listAll(),
    ]);

    return { categories, items };
  }

  async createMenuItem(
    dto: CreateMenuItemDto,
    userId = 'system',
  ): Promise<MenuItem> {
    if (!(await this.categories.exists(dto.categoryId))) {
      throw new NotFoundException(
        `Danh mục với ID '${dto.categoryId}' không tồn tại`,
      );
    }

    if (await this.menuItems.nameTaken(dto.name.trim())) {
      throw new ConflictException(`Món ăn có tên '${dto.name}' đã tồn tại`);
    }

    const savedItem = await this.menuItems.create({
      ...dto,
      name: dto.name.trim(),
      categoryId: new Types.ObjectId(dto.categoryId),
    });

    await this.menuHistoryManager.pushCommand(userId, {
      type: 'CREATE',
      menuItemId: savedItem._id.toString(),
      previousData: null,
      newData: savedItem.toObject(),
    });

    return savedItem;
  }

  /** Cập nhật món; trạng thái cũ được đẩy vào ngăn xếp lịch sử để hoàn tác. */
  async updateMenuItem(
    id: string,
    dto: UpdateMenuItemDto,
    userId = 'system',
  ): Promise<MenuItem> {
    const menuItem = await this.menuItems.findById(id);
    if (!menuItem) {
      throw new NotFoundException(`Món ăn với ID '${id}' không tồn tại`);
    }

    if (dto.categoryId) {
      if (!(await this.categories.exists(dto.categoryId))) {
        throw new NotFoundException(
          `Danh mục với ID '${dto.categoryId}' không tồn tại`,
        );
      }
    }

    if (dto.name) {
      const trimmedName = dto.name.trim();
      if (trimmedName !== menuItem.name) {
        if (await this.menuItems.nameTaken(trimmedName)) {
          throw new ConflictException(
            `Món ăn có tên '${trimmedName}' đã tồn tại`,
          );
        }
      }
    }

    const previousData = menuItem.toObject();

    if (dto.categoryId)
      menuItem.categoryId = new Types.ObjectId(dto.categoryId);
    if (dto.name) menuItem.name = dto.name.trim();
    if (dto.description !== undefined) menuItem.description = dto.description;
    if (dto.price !== undefined) menuItem.price = dto.price;
    if (dto.imageUrl !== undefined) menuItem.imageUrl = dto.imageUrl;
    if (dto.isAvailable !== undefined) menuItem.isAvailable = dto.isAvailable;
    if (dto.options !== undefined) menuItem.options = dto.options;

    const updatedMenuItem = await this.menuItems.save(menuItem);

    await this.menuHistoryManager.pushCommand(userId, {
      type: 'UPDATE',
      menuItemId: id,
      previousData,
      newData: updatedMenuItem.toObject(),
    });

    return updatedMenuItem;
  }

  /** Xóa vĩnh viễn món; trạng thái cũ được đẩy vào ngăn xếp lịch sử để hoàn tác. */
  async deleteMenuItem(id: string, userId = 'system'): Promise<MenuItem> {
    const menuItem = await this.menuItems.findById(id);
    if (!menuItem) {
      throw new NotFoundException(`Món ăn với ID '${id}' không tồn tại`);
    }

    const previousData = menuItem.toObject();

    await this.menuItems.deleteById(id);

    await this.menuHistoryManager.pushCommand(userId, {
      type: 'DELETE',
      menuItemId: id,
      previousData,
      newData: null,
    });

    return menuItem;
  }

  async undoMenuItemChange(userId = 'system'): Promise<unknown> {
    const command = await this.menuHistoryManager.popUndo(userId);
    if (!command) {
      throw new BadRequestException(
        'Không có thao tác nào để hoàn tác (Undo Stack rỗng)',
      );
    }

    const { type, menuItemId } = command;
    const previousData = command.previousData as Record<string, unknown>;
    let res: unknown;

    if (type === 'UPDATE') {
      const menuItem = await this.menuItems.findById(menuItemId);
      if (!menuItem) {
        const restoredItem = await this.menuItems.restore(previousData);
        res = {
          message: 'Hoàn tác thành công (Khôi phục món ăn đã bị xóa)',
          item: restoredItem,
        };
      } else {
        Object.assign(menuItem, previousData);
        const saved = await this.menuItems.save(menuItem);
        res = { message: 'Hoàn tác cập nhật thành công', item: saved };
      }
    } else if (type === 'CREATE') {
      await this.menuItems.deleteById(menuItemId);
      res = {
        message: 'Hoàn tác tạo mới thành công (Đã xóa món ăn)',
        menuItemId,
      };
    } else if (type === 'DELETE') {
      const restoredItem = await this.menuItems.restore(previousData);
      res = {
        message: 'Hoàn tác xóa thành công (Khôi phục món ăn)',
        item: restoredItem,
      };
    }

    return res;
  }

  async redoMenuItemChange(userId = 'system'): Promise<unknown> {
    const command = await this.menuHistoryManager.popRedo(userId);
    if (!command) {
      throw new BadRequestException(
        'Không có thao tác nào để làm lại (Redo Stack rỗng)',
      );
    }

    const { type, menuItemId } = command;
    const newData = command.newData as Record<string, unknown>;
    let res: unknown;

    if (type === 'UPDATE') {
      const menuItem = await this.menuItems.findById(menuItemId);
      if (!menuItem) {
        throw new NotFoundException(
          `Không tìm thấy món ăn với ID '${menuItemId}' để làm lại cập nhật`,
        );
      }
      Object.assign(menuItem, newData);
      const saved = await this.menuItems.save(menuItem);
      res = { message: 'Làm lại cập nhật thành công', item: saved };
    } else if (type === 'CREATE') {
      const recreatedItem = await this.menuItems.restore(newData);
      res = { message: 'Làm lại tạo mới thành công', item: recreatedItem };
    } else if (type === 'DELETE') {
      await this.menuItems.deleteById(menuItemId);
      res = {
        message: 'Làm lại xóa thành công (Đã xóa lại món ăn)',
        menuItemId,
      };
    }

    return res;
  }
}
