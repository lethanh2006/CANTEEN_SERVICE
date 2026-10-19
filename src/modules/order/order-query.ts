import { BadRequestException } from '@nestjs/common';
import { QueryFilter, Types } from 'mongoose';

import type { OrderDocument } from '../../schemas/order.schema';
import type { ListOrdersQueryDto } from './dto/list-orders-query.dto';

export function buildOrderListFilter(
  query: ListOrdersQueryDto,
): QueryFilter<OrderDocument> {
  const filter: QueryFilter<OrderDocument> = {};
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  if (query.userId) filter.userId = new Types.ObjectId(query.userId);
  if (query.tableId) filter.tableId = new Types.ObjectId(query.tableId);

  const from = query.from ? new Date(query.from) : undefined;
  const to = query.to ? new Date(query.to) : undefined;
  if (from && to && from > to) {
    throw new BadRequestException(
      'Thời gian bắt đầu phải nhỏ hơn hoặc bằng thời gian kết thúc',
    );
  }
  if (from || to) {
    filter.createdAt = {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lte: to } : {}),
    };
  }
  return filter;
}
