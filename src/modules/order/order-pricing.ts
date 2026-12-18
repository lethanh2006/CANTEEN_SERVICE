import { AppException } from '../../common/errors/app.exception';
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
      throw new AppException('MENU_ITEM_NOT_FOUND', { id: itemDto.menuItemId });
    }

    if (menuItem.isAvailable === false) {
      throw new AppException('MENU_ITEM_UNAVAILABLE', { name: menuItem.name });
    }

    if (!activeCategories.has(menuItem.categoryId.toString())) {
      throw new AppException('MENU_CATEGORY_HIDDEN', { name: menuItem.name });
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
      throw new AppException('MENU_ITEM_PRICE_INVALID', {
        name: menuItem.name,
      });
    }
    const lineAmount = (unitPrice + optionsTotalPrice) * itemDto.quantity;
    if (
      !Number.isSafeInteger(itemDto.quantity) ||
      itemDto.quantity < 1 ||
      !Number.isSafeInteger(lineAmount) ||
      lineAmount < 0 ||
      !Number.isSafeInteger(totalAmount + lineAmount)
    ) {
      throw new AppException('ORDER_TOTAL_INVALID');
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
      throw new AppException('MENU_OPTION_NOT_FOUND', {
        option: requested.name,
        item: menuItem.name,
      });
    }
    if (selectedNames.has(normalizedName)) {
      throw new AppException('MENU_OPTION_DUPLICATE', {
        option: requested.name,
        item: menuItem.name,
      });
    }
    if (!Number.isSafeInteger(authoritative.price) || authoritative.price < 0) {
      throw new AppException('MENU_OPTION_PRICE_INVALID', {
        option: authoritative.name,
        item: menuItem.name,
      });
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
