import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { CoreModule } from './core/core.module';
import { DatabaseModule } from './database/database.module';
import { CategoryModule } from './modules/category/category.module';
import { HealthModule } from './modules/health/health.module';
import { MenuModule } from './modules/menu/menu.module';
import { OrderModule } from './modules/order/order.module';
import { RedisModule } from './modules/redis/redis.module';
import { ReviewModule } from './modules/review/review.module';
import { TableModule } from './modules/table/table.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../.env', '.env'] }),
    CoreModule,
    DatabaseModule,
    RedisModule,
    HealthModule,
    TableModule,
    MenuModule,
    OrderModule,
    CategoryModule,
    ReviewModule,
  ],
})
export class AppModule {}
