import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';

import type { MenuItemDocument } from '../../schemas/menu-item.schema';
import type { CreateOrderDto } from './dto/create-order.dto';
import { priceOrderItems } from './order-pricing';

const categoryId = new Types.ObjectId();
const menuItemId = new Types.ObjectId();

function menuItem(overrides: Record<string, unknown> = {}): MenuItemDocument {
  return {
    _id: menuItemId,
    name: 'Cơm tấm',
    price: 50_000,
    categoryId,
    isAvailable: true,
    options: [
      { name: 'Thêm trứng', price: 5_000 },
      { name: 'Thêm sườn', price: 15_000 },
    ],
    ...overrides,
  } as unknown as MenuItemDocument;
}

function price(
  items: CreateOrderDto['items'],
  menu: MenuItemDocument = menuItem(),
  activeCategories = new Set([categoryId.toString()]),
) {
  return priceOrderItems(
    items,
    new Map([[menuItemId.toString(), menu]]),
    activeCategories,
  );
}

const line = (extra: Record<string, unknown> = {}) =>
  [
    { menuItemId: menuItemId.toString(), quantity: 2, ...extra },
  ] as CreateOrderDto['items'];

describe('priceOrderItems', () => {
  it('prices every line from the menu, options included', () => {
    const { orderItems, totalAmount } = price(
      line({ selectedOptions: [{ name: 'Thêm trứng' }], note: 'ít cơm' }),
    );

    expect(totalAmount).toBe((50_000 + 5_000) * 2);
    expect(orderItems).toEqual([
      {
        menuItemId,
        name: 'Cơm tấm',
        quantity: 2,
        unitPrice: 50_000,
        selectedOptions: [{ name: 'Thêm trứng', price: 5_000 }],
        note: 'ít cơm',
      },
    ]);
  });

  it('sums several lines and defaults the note to an empty string', () => {
    const { orderItems, totalAmount } = price([
      { menuItemId: menuItemId.toString(), quantity: 1 },
      { menuItemId: menuItemId.toString(), quantity: 3 },
    ] as CreateOrderDto['items']);

    expect(totalAmount).toBe(50_000 * 4);
    expect(orderItems.map((item) => item.note)).toEqual(['', '']);
  });

  it('matches option names ignoring case, spacing and Unicode form, and returns the stored name', () => {
    const { orderItems } = price(
      line({ selectedOptions: [{ name: '  THÊM TRỨNG ' }] }),
    );

    expect(orderItems[0].selectedOptions).toEqual([
      { name: 'Thêm trứng', price: 5_000 },
    ]);
  });

  it('rejects a menu item that does not exist', () => {
    expect(() =>
      priceOrderItems(line(), new Map(), new Set([categoryId.toString()])),
    ).toThrow(NotFoundException);
  });

  it('rejects an unavailable item and an item in a hidden category', () => {
    expect(() => price(line(), menuItem({ isAvailable: false }))).toThrow(
      ConflictException,
    );
    expect(() => price(line(), menuItem(), new Set())).toThrow(
      ConflictException,
    );
  });

  it('rejects a stored price that is not a non-negative safe integer', () => {
    for (const bad of [-1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 2]) {
      expect(() => price(line(), menuItem({ price: bad }))).toThrow(
        ConflictException,
      );
    }
  });

  it('rejects quantities that are not positive safe integers', () => {
    for (const quantity of [0, -1, 1.5]) {
      expect(() => price(line({ quantity }))).toThrow(ConflictException);
    }
  });

  it('rejects a total that would exceed the safe integer range', () => {
    expect(() =>
      price(
        line({ quantity: 2 }),
        menuItem({ price: Number.MAX_SAFE_INTEGER }),
      ),
    ).toThrow(ConflictException);
  });

  it('rejects unknown and duplicated options', () => {
    expect(() =>
      price(line({ selectedOptions: [{ name: 'Thêm chả' }] })),
    ).toThrow(BadRequestException);
    expect(() =>
      price(
        line({
          selectedOptions: [{ name: 'Thêm trứng' }, { name: 'thêm TRỨNG' }],
        }),
      ),
    ).toThrow(BadRequestException);
  });

  it('rejects an option whose stored price is invalid', () => {
    const broken = menuItem({ options: [{ name: 'Thêm trứng', price: -5 }] });

    expect(() =>
      price(line({ selectedOptions: [{ name: 'Thêm trứng' }] }), broken),
    ).toThrow(ConflictException);
  });
});
