import { Types } from 'mongoose';

import type { ListOrdersQueryDto } from './dto/list-orders-query.dto';
import { buildOrderListFilter } from './order-query';

/** Mã lỗi mà `run` ném ra; undefined nếu không ném. */
function thrownCode(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return (error as { code?: unknown }).code;
  }
  return undefined;
}

const query = (value: Record<string, unknown>) =>
  value as unknown as ListOrdersQueryDto;

describe('buildOrderListFilter', () => {
  it('returns an empty filter when nothing is asked for', () => {
    expect(buildOrderListFilter(query({}))).toEqual({});
  });

  it('maps status, payment status, user and table', () => {
    const userId = new Types.ObjectId();
    const tableId = new Types.ObjectId();

    expect(
      buildOrderListFilter(
        query({
          status: 'CREATED',
          paymentStatus: 'PENDING',
          userId: userId.toString(),
          tableId: tableId.toString(),
        }),
      ),
    ).toEqual({
      status: 'CREATED',
      paymentStatus: 'PENDING',
      userId,
      tableId,
    });
  });

  it('builds an inclusive createdAt range from either or both bounds', () => {
    const from = '2026-10-01T00:00:00.000Z';
    const to = '2026-10-31T23:59:59.999Z';

    expect(buildOrderListFilter(query({ from }))).toEqual({
      createdAt: { $gte: new Date(from) },
    });
    expect(buildOrderListFilter(query({ to }))).toEqual({
      createdAt: { $lte: new Date(to) },
    });
    expect(buildOrderListFilter(query({ from, to }))).toEqual({
      createdAt: { $gte: new Date(from), $lte: new Date(to) },
    });
  });

  it('rejects a range that ends before it starts', () => {
    expect(
      thrownCode(() =>
        buildOrderListFilter(
          query({
            from: '2026-10-31T00:00:00.000Z',
            to: '2026-10-01T00:00:00.000Z',
          }),
        ),
      ),
    ).toBe('TIME_RANGE_INVALID');
  });
});
