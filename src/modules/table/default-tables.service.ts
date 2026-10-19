import { Injectable, OnApplicationBootstrap } from '@nestjs/common';

import { TableRepository } from '../../repositories/table.repository';

const DEFAULT_TABLE_NAMES = Array.from(
  { length: 20 },
  (_, index) => `Bàn ${String(index + 1).padStart(2, '0')}`,
);
const DEFAULT_CAPACITY = 4;

/** Khởi tạo bàn mặc định một lần, không ghi đè dữ liệu đang có. */
@Injectable()
export class DefaultTablesService implements OnApplicationBootstrap {
  constructor(private readonly tables: TableRepository) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.tables.seedMissing(DEFAULT_TABLE_NAMES, DEFAULT_CAPACITY);
  }
}
