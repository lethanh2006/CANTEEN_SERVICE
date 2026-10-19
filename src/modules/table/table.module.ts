import { Module } from '@nestjs/common';

import { RepositoriesModule } from '../../repositories/repositories.module';
import { DefaultTablesService } from './default-tables.service';
import { TableController } from './table.controller';
import { TableService } from './table.service';

@Module({
  imports: [RepositoriesModule],
  controllers: [TableController],
  providers: [TableService, DefaultTablesService],
  exports: [TableService],
})
export class TableModule {}
