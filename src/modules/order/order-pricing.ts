import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import type { PricedMenuItem } from '../../repositories/menu-item.repository';
import type { OrderItem } from '../../schemas/order.schema';
import type { CreateOrderDto } from './dto/create-order.dto';

/**
 * Tính tiền giỏ hàng theo menu gốc: giá món và giá lựa chọn luôn lấy từ MongoDB,
 * không bao giờ tin client, và mọi số tiền phải là số nguyên VND an toàn.
 */
export function priceOrderItems(
  items: CreateOrderDto['items'],
  menuItemsById: ReadonlyMap<string, PricedMenuItem>,
  activeCategories: ReadonlySet<string>,
): { orderItems: OrderItem[]; totalAmount: number } {
  const orderItems: OrderItem[] = [];
  let totalAmount = 0;

  for (const itemDto of items) {
    const menuItem = menuItemsById.get(itemDto.menuItemId.toLowerCase());
    if (!menuItem) {
      throw new NotFoundException(
        `Món ăn với ID '${itemDto.menuItemId}' không tồn tại`,
      );
    }

    if (menuItem.isAvailable === false) {
      throw new ConflictException(
        `Món ăn '${menuItem.name}' tạm thời ngưng phục vụ`,
      );
    }

    if (!activeCategories.has(menuItem.categoryId.toString())) {
      throw new ConflictException(
        `Danh mục của món '${menuItem.name}' đang tạm ẩn`,
      );
    }

    const selectedOptions = resolveSelectedOptions(
      menuItem,
      itemDto.selectedOptions,
    );
    const optionsTotalPrice = selectedOptions.reduce(
      (total, option) => total + option.price,
      0,
    );

    const unitPrice = menuItem.price;
    if (!Number.isSafeInteger(unitPrice) || unitPrice < 0) {
      throw new ConflictException(
        `Giá món '${menuItem.name}' không phải số nguyên VND hợp lệ`,
      );
    }
    const lineAmount = (unitPrice + optionsTotalPrice) * itemDto.quantity;
    if (
      !Number.isSafeInteger(itemDto.quantity) ||
      itemDto.quantity < 1 ||
      !Number.isSafeInteger(lineAmount) ||
      lineAmount < 0 ||
      !Number.isSafeInteger(totalAmount + lineAmount)
    ) {
      throw new ConflictException(
        'Tổng tiền đơn hàng không phải số nguyên VND an toàn',
      );
    }
    totalAmount += lineAmount;

    orderItems.push({
      menuItemId: menuItem._id,
      name: menuItem.name,
      quantity: itemDto.quantity,
      unitPrice: unitPrice,
      selectedOptions: selectedOptions,
      note: itemDto.note || '',
    });
  }

  return { orderItems, totalAmount };
}

/**
 * Giá tùy chọn luôn được lấy từ MenuItem trong MongoDB.
 */
function resolveSelectedOptions(
  menuItem: PricedMenuItem,
  requestedOptions: Array<{ name: string }> | undefined,
): Array<{ name: string; price: number }> {
  if (!requestedOptions?.length) {
    return [];
  }

  const availableOptions = new Map(
    (menuItem.options ?? []).map((option) => [
      normalizeOptionName(option.name),
      option,
    ]),
  );
  const selectedNames = new Set<string>();

  return requestedOptions.map((requested) => {
    const normalizedName = normalizeOptionName(requested.name);
    const authoritative = availableOptions.get(normalizedName);
    if (!authoritative) {
      throw new BadRequestException(
        `Tùy chọn '${requested.name}' không tồn tại trong món '${menuItem.name}'`,
      );
    }
    if (selectedNames.has(normalizedName)) {
      throw new BadRequestException(
        `Tùy chọn '${requested.name}' bị chọn trùng trong món '${menuItem.name}'`,
      );
    }
    if (!Number.isSafeInteger(authoritative.price) || authoritative.price < 0) {
      throw new ConflictException(
        `Giá tùy chọn '${authoritative.name}' của món '${menuItem.name}' không hợp lệ`,
      );
    }

    selectedNames.add(normalizedName);
    return {
      name: authoritative.name,
      price: authoritative.price,
    };
  });
}

function normalizeOptionName(name: string): string {
  return name.trim().normalize('NFKC').toLocaleLowerCase('vi-VN');
}
