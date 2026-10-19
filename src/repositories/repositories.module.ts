import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Category, CategorySchema } from '../schemas/category.schema';
import { MenuItem, MenuItemSchema } from '../schemas/menu-item.schema';
import {
  OrderCounter,
  OrderCounterSchema,
} from '../schemas/order-counter.schema';
import { Order, OrderSchema } from '../schemas/order.schema';
import { Review, ReviewSchema } from '../schemas/review.schema';
import { Table, TableSchema } from '../schemas/table.schema';
import { CategoryRepository } from './category.repository';
import { MenuItemRepository } from './menu-item.repository';
import { OrderCounterRepository } from './order-counter.repository';
import { OrderRepository } from './order.repository';
import { ReviewRepository } from './review.repository';
import { TableRepository } from './table.repository';

const REPOSITORIES = [
  CategoryRepository,
  MenuItemRepository,
  OrderCounterRepository,
  OrderRepository,
  ReviewRepository,
  TableRepository,
];

/** Nơi duy nhất đăng ký model Mongo; các module nghiệp vụ chỉ dùng repository. */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Category.name, schema: CategorySchema },
      { name: MenuItem.name, schema: MenuItemSchema },
      { name: OrderCounter.name, schema: OrderCounterSchema },
      { name: Order.name, schema: OrderSchema },
      { name: Review.name, schema: ReviewSchema },
      { name: Table.name, schema: TableSchema },
    ]),
  ],
  providers: REPOSITORIES,
  exports: REPOSITORIES,
})
export class RepositoriesModule {}
