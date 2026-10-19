import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { Authenticated, Roles } from '../../common/decorators/access.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import { type AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import { ListOrdersQueryDto } from './dto/list-orders-query.dto';
import { OrderService } from './order.service';

/**
 * Đơn hàng thu tiền mặt: người dùng đặt, xem và hủy đơn của mình; ADMIN xem toàn bộ đơn và xác
 * nhận thu tiền.
 */
@Controller('api/canteen/orders')
@UseGuards(RolesGuard)
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

  /** Tạo đơn mới với trạng thái CREATED. */
  @Post()
  @Authenticated()
  createOrder(
    @Body() createOrderDto: CreateOrderDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.orderService.createOrder(createOrderDto, user);
  }

  @Get('my-orders')
  @Authenticated()
  getMyOrders(@CurrentUser() user: AuthenticatedUser) {
    return this.orderService.getMyOrders(user);
  }

  @Get()
  @Roles(Role.ADMIN)
  listOrders(@Query() query: ListOrdersQueryDto) {
    return this.orderService.listOrders(query);
  }

  /** Chi tiết đơn; chỉ chủ đơn hoặc admin xem được. */
  @Get(':id')
  @Authenticated()
  getOrderById(
    @Param('id', new ParseObjectIdPipe('ID đơn hàng')) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.orderService.getOrderById(id, user);
  }

  /** Chủ đơn hoặc admin hủy đơn mới, chưa thanh toán. */
  @Patch(':id/cancel')
  @Authenticated()
  cancelOrder(
    @Param('id', new ParseObjectIdPipe('ID đơn hàng')) id: string,
    @Body() body: CancelOrderDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.orderService.cancelOrder(id, user, body.reason);
  }

  /** Admin xác nhận đã thu tiền mặt; đây là thao tác thanh toán duy nhất hiện nay. */
  @Patch(':id/payment/cash')
  @Roles(Role.ADMIN)
  confirmCashPayment(
    @Param('id', new ParseObjectIdPipe('ID đơn hàng')) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.orderService.confirmCashPayment(id, user);
  }
}
