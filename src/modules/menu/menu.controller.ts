import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { Roles } from '../../common/decorators/access.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import { type AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { CreateMenuItemDto } from './dto/create-menu-item.dto';
import { UpdateMenuItemDto } from './dto/update-menu-item.dto';
import { MenuService } from './menu.service';

/**
 * Thực đơn: khách xem và tìm món đang bán; ADMIN quản lý món, kể cả hoàn tác và làm lại thay
 * đổi.
 */
@Controller('api/canteen')
@UseGuards(RolesGuard)
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  @Get('menu')
  getMenu() {
    return this.menuService.getMenu();
  }

  @Get('menu/search')
  searchMenu(@Query('q') query: string) {
    return this.menuService.searchMenuItems(query || '');
  }

  /** Cả món và danh mục đang ẩn, để admin bật lại hoặc chỉnh sửa. */
  @Get('admin/menu')
  @Roles(Role.ADMIN)
  getAdminMenu() {
    return this.menuService.getAdminMenu();
  }

  @Post('admin/menu')
  @Roles(Role.ADMIN)
  createMenuItem(
    @Body() createMenuItemDto: CreateMenuItemDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const userId = user?._id || 'system';
    return this.menuService.createMenuItem(createMenuItemDto, userId);
  }

  /** Cập nhật món; trạng thái cũ được đẩy vào ngăn xếp hoàn tác. */
  @Put('admin/menu/:id')
  @Roles(Role.ADMIN)
  updateMenuItem(
    @Param('id', new ParseObjectIdPipe('ID món ăn')) id: string,
    @Body() updateMenuItemDto: UpdateMenuItemDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const userId = user?._id || 'system';
    return this.menuService.updateMenuItem(id, updateMenuItemDto, userId);
  }

  /** Xóa vĩnh viễn món; trạng thái cũ vẫn vào ngăn xếp hoàn tác. */
  @Delete('admin/menu/:id')
  @Roles(Role.ADMIN)
  deleteMenuItem(
    @Param('id', new ParseObjectIdPipe('ID món ăn')) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const userId = user?._id || 'system';
    return this.menuService.deleteMenuItem(id, userId);
  }

  @Post('admin/menu/undo')
  @Roles(Role.ADMIN)
  undoMenuItemChange(@CurrentUser() user: AuthenticatedUser) {
    const userId = user?._id || 'system';
    return this.menuService.undoMenuItemChange(userId);
  }

  @Post('admin/menu/redo')
  @Roles(Role.ADMIN)
  redoMenuItemChange(@CurrentUser() user: AuthenticatedUser) {
    const userId = user?._id || 'system';
    return this.menuService.redoMenuItemChange(userId);
  }
}
