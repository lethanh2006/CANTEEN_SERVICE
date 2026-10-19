import { Module } from '@nestjs/common';

import { RepositoriesModule } from '../../repositories/repositories.module';
import { MenuController } from './menu.controller';
import { MenuService } from './menu.service';
import { MenuHistoryManager } from './undo-stack';

@Module({
  imports: [RepositoriesModule],
  controllers: [MenuController],
  providers: [MenuService, MenuHistoryManager],
  exports: [MenuService, MenuHistoryManager],
})
export class MenuModule {}
