import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';

import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { authenticatedUserId } from '../../common/utils/authenticated-user.util';
import { CategoryRepository } from '../../repositories/category.repository';
import { MenuItemRepository } from '../../repositories/menu-item.repository';
import { OrderCounterRepository } from '../../repositories/order-counter.repository';
import { OrderRepository } from '../../repositories/order.repository';
import { TableRepository } from '../../repositories/table.repository';
import type { Order } from '../../schemas/order.schema';
import { CreateOrderDto } from './dto/create-order.dto';
import { ListOrdersQueryDto } from './dto/list-orders-query.dto';
import { OrderNumberSequence } from './order-number-sequence';
import { priceOrderItems } from './order-pricing';
import { buildOrderListFilter } from './order-query';
import { OrderSettlementService } from './order-settlement.service';
import { OrderTableClaims } from './order-table-claims';

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);
  private readonly orderNumbers: OrderNumberSequence;
  private readonly tableClaims: OrderTableClaims;

  constructor(
    private readonly orders: OrderRepository,
    private readonly menuItems: MenuItemRepository,
    private readonly categories: CategoryRepository,
    private readonly orderSettlementService: OrderSettlementService,
    tables: TableRepository,
    counters: OrderCounterRepository,
  ) {
    this.orderNumbers = new OrderNumberSequence(orders, counters);
    this.tableClaims = new OrderTableClaims(orders, tables, this.logger);
  }

  async createOrder(
    dto: CreateOrderDto,
    user: AuthenticatedUser,
  ): Promise<Order> {
    const userId = new Types.ObjectId(authenticatedUserId(user));
    const userRole = (user.role ?? 'user').toLowerCase();

    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Đơn hàng phải có ít nhất một món ăn');
    }

    // Đọc món và danh mục theo lô, không truy vấn lại theo từng dòng giỏ hàng.
    const menuItemIds = [
      ...new Set(
        dto.items.map((item) =>
          new Types.ObjectId(item.menuItemId).toHexString(),
        ),
      ),
    ].map((id) => new Types.ObjectId(id));
    const menuItems = await this.menuItems.findForPricing(menuItemIds);
    const menuItemsById = new Map(
      menuItems.map((item) => [item._id.toString(), item]),
    );
    const categoryIds = [
      ...new Map(
        menuItems.map((item) => [item.categoryId.toString(), item.categoryId]),
      ).values(),
    ];
    const activeCategoryIds =
      categoryIds.length > 0
        ? await this.categories.activeIds(categoryIds)
        : [];
    const activeCategories = new Set(
      activeCategoryIds.map((id) => id.toString()),
    );

    const { orderItems, totalAmount } = priceOrderItems(
      dto.items,
      menuItemsById,
      activeCategories,
    );

    if (dto.paymentMethod && dto.paymentMethod !== 'CASH') {
      throw new BadRequestException(
        'Phương thức thanh toán hiện chỉ hỗ trợ tiền mặt (CASH)',
      );
    }
    const paymentMethod = 'CASH';

    if (!dto.tableId) {
      throw new BadRequestException('Cần chọn bàn trước khi gọi món');
    }

    const tableClaim = await this.tableClaims.claim(dto.tableId);
    try {
      const orderNumber = await this.orderNumbers.next();
      const savedOrder = await this.orders.create({
        orderNumber,
        userId,
        userRole,
        tableId: tableClaim.tableId,
        items: orderItems,
        totalAmount,
        finalAmount: totalAmount,
        status: 'CREATED',
        paymentStatus: 'PENDING',
        paymentMethod,
      });
      await this.tableClaims.confirmOccupied(tableClaim.tableId);
      return savedOrder;
    } catch (error) {
      if (tableClaim.transitionedFromEmpty) {
        await this.tableClaims.release(tableClaim.tableId);
      }
      throw error;
    }
  }

  async getMyOrders(user: AuthenticatedUser): Promise<Order[]> {
    const rawUserId = authenticatedUserId(user);

    return await this.orders.listByUser(new Types.ObjectId(rawUserId));
  }

  async listOrders(query: ListOrdersQueryDto) {
    const filter = buildOrderListFilter(query);

    const page = query.page || 1;
    const limit = query.limit || 20;
    const { rows: orders, total } = await this.orders.page(filter, page, limit);

    return {
      orders,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getOrderById(id: string, user?: AuthenticatedUser): Promise<Order> {
    const order = await this.orders.findById(id);
    if (!order) {
      throw new NotFoundException(`Đơn hàng với ID '${id}' không tồn tại`);
    }

    if (user) {
      const requesterId = user._id;
      const privilegedRoles = new Set(['admin']);
      if (
        order.userId.toString() !== requesterId &&
        !privilegedRoles.has(user.role?.toLowerCase() ?? '')
      ) {
        throw new ForbiddenException('Bạn không có quyền xem đơn hàng này');
      }
    }

    return order;
  }

  /** Hủy đơn có kiểm tra chủ sở hữu, vai trò và trạng thái hiện tại. */
  async cancelOrder(
    id: string,
    user: AuthenticatedUser,
    reason?: string,
  ): Promise<Order> {
    const rawUserId = authenticatedUserId(user);

    const order = await this.orders.findById(id);
    if (!order) {
      throw new NotFoundException(`Đơn hàng với ID '${id}' không tồn tại`);
    }

    const isOwner = order.userId.toString() === rawUserId;
    const isOperator = user.role?.toLowerCase() === 'admin';
    if (!isOwner && !isOperator) {
      throw new ForbiddenException('Bạn không có quyền hủy đơn hàng này');
    }

    if (order.status === 'CANCELLED') {
      return order;
    }
    if (order.paymentStatus === 'PAID') {
      throw new ConflictException('Đơn hàng đã thanh toán không thể hủy');
    }
    if (order.status !== 'CREATED') {
      throw new ConflictException(
        `Đơn hàng ở trạng thái '${order.status}' không thể hủy`,
      );
    }

    const cancellationReason = reason?.trim();
    const cancelledOrder = await this.orders.cancel(
      order._id,
      new Types.ObjectId(rawUserId),
      cancellationReason,
    );
    if (!cancelledOrder) {
      throw new ConflictException(
        'Đơn hàng đã thay đổi trạng thái hoặc thanh toán; vui lòng tải lại',
      );
    }
    await this.orderSettlementService.reconcileTableForOrder(
      cancelledOrder._id,
    );
    return cancelledOrder;
  }

  /** Admin xác nhận đã thu tiền mặt; đây là thao tác thanh toán duy nhất hiện tại. */
  async confirmCashPayment(
    id: string,
    admin: AuthenticatedUser,
  ): Promise<Order> {
    const rawAdminId = authenticatedUserId(
      admin,
      'Thông tin quản trị viên không hợp lệ',
    );
    if (admin.role?.toLowerCase() !== 'admin') {
      throw new ForbiddenException('Chỉ admin được xác nhận thu tiền mặt');
    }

    const order = await this.orders.findById(id);
    if (!order) {
      throw new NotFoundException(`Đơn hàng với ID '${id}' không tồn tại`);
    }
    if (order.status === 'CANCELLED') {
      throw new ConflictException('Đơn hàng đã hủy không thể thu tiền');
    }
    if (order.paymentMethod !== 'CASH') {
      throw new ConflictException(
        'Đơn hàng không thuộc phương thức thanh toán tiền mặt',
      );
    }
    if (order.paymentStatus === 'PAID') {
      await this.orderSettlementService.reconcileTableForOrder(order._id);
      return order;
    }

    const updatedOrder = await this.orders.markCashPaid(
      order._id,
      new Types.ObjectId(rawAdminId),
    );
    if (!updatedOrder) {
      throw new ConflictException(
        'Đơn hàng đã thay đổi trạng thái hoặc thanh toán; vui lòng tải lại',
      );
    }
    await this.orderSettlementService.reconcileTableForOrder(updatedOrder._id);
    return updatedOrder;
  }
}
