import { HttpStatus } from '@nestjs/common';

import type { ErrorDefinition } from './app.exception';

/**
 * Mọi lỗi nghiệp vụ Canteen trả cho client. Client rẽ nhánh theo mã; câu thông báo chỉ để hiển thị
 * và đổi được mà không ảnh hưởng client.
 */
export const ERRORS = {
  AUTH_REQUIRED: {
    status: HttpStatus.UNAUTHORIZED,
    message: 'Yêu cầu thông tin định danh người dùng',
  },
  AUTH_PAYLOAD_INVALID: {
    status: HttpStatus.UNAUTHORIZED,
    message: 'Thông tin định danh không hợp lệ',
  },
  ROLE_FORBIDDEN: {
    status: HttpStatus.FORBIDDEN,
    message: 'Bạn không có quyền truy cập vào tài nguyên này',
  },

  OBJECT_ID_INVALID: {
    status: HttpStatus.BAD_REQUEST,
    message: ({ field }: { field: string }) =>
      `${field} không đúng định dạng ObjectId`,
  },
  SORT_FIELD_INVALID: {
    status: HttpStatus.BAD_REQUEST,
    message: ({
      field,
      allowed,
    }: {
      field: string;
      allowed: readonly string[];
    }) =>
      `Không hỗ trợ sắp xếp theo '${field}'. Các trường hợp lệ: ${allowed.join(', ')}`,
  },
  UPDATE_EMPTY: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Cần cung cấp ít nhất một trường để cập nhật',
  },
  TIME_RANGE_INVALID: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Thời gian bắt đầu phải nhỏ hơn hoặc bằng thời gian kết thúc',
  },

  CATEGORY_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: ({ id }: { id: string }) =>
      `Danh mục với ID '${id}' không tồn tại`,
  },
  CATEGORY_NAME_TAKEN: {
    status: HttpStatus.CONFLICT,
    message: ({ name }: { name: string }) =>
      `Danh mục có name '${name}' đã tồn tại`,
  },
  CATEGORY_DUPLICATE: {
    status: HttpStatus.CONFLICT,
    message: ({ field }: { field: string }) => `Danh mục có ${field} bị trùng`,
  },
  CATEGORY_IN_USE: {
    status: HttpStatus.CONFLICT,
    message: ({ name }: { name: string }) =>
      `Không thể xóa danh mục '${name}' vì vẫn còn món ăn liên quan`,
  },

  MENU_ITEM_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: ({ id }: { id: string }) => `Món ăn với ID '${id}' không tồn tại`,
  },
  MENU_ITEM_NAME_TAKEN: {
    status: HttpStatus.CONFLICT,
    message: ({ name }: { name: string }) =>
      `Món ăn có tên '${name}' đã tồn tại`,
  },
  MENU_ITEM_UNAVAILABLE: {
    status: HttpStatus.CONFLICT,
    message: ({ name }: { name: string }) =>
      `Món ăn '${name}' tạm thời ngưng phục vụ`,
  },
  MENU_CATEGORY_HIDDEN: {
    status: HttpStatus.CONFLICT,
    message: ({ name }: { name: string }) =>
      `Danh mục của món '${name}' đang tạm ẩn`,
  },
  MENU_ITEM_PRICE_INVALID: {
    status: HttpStatus.CONFLICT,
    message: ({ name }: { name: string }) =>
      `Giá món '${name}' không phải số nguyên VND hợp lệ`,
  },
  MENU_OPTION_NOT_FOUND: {
    status: HttpStatus.BAD_REQUEST,
    message: ({ option, item }: { option: string; item: string }) =>
      `Tùy chọn '${option}' không tồn tại trong món '${item}'`,
  },
  MENU_OPTION_DUPLICATE: {
    status: HttpStatus.BAD_REQUEST,
    message: ({ option, item }: { option: string; item: string }) =>
      `Tùy chọn '${option}' bị chọn trùng trong món '${item}'`,
  },
  MENU_OPTION_PRICE_INVALID: {
    status: HttpStatus.CONFLICT,
    message: ({ option, item }: { option: string; item: string }) =>
      `Giá tùy chọn '${option}' của món '${item}' không hợp lệ`,
  },
  MENU_UNDO_EMPTY: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Không có thao tác nào để hoàn tác',
  },
  MENU_REDO_EMPTY: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Không có thao tác nào để làm lại',
  },

  ORDER_TOTAL_INVALID: {
    status: HttpStatus.CONFLICT,
    message: 'Tổng tiền đơn hàng không phải số nguyên VND an toàn',
  },
  ORDER_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: ({ id }: { id: string }) =>
      `Đơn hàng với ID '${id}' không tồn tại`,
  },

  TABLE_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: ({ id }: { id: string }) => `Bàn ăn với ID '${id}' không tồn tại`,
  },
  TABLE_NAME_TAKEN: {
    status: HttpStatus.CONFLICT,
    message: ({ name }: { name: string }) =>
      `Bàn ăn có name '${name}' đã tồn tại`,
  },
  TABLE_DUPLICATE: {
    status: HttpStatus.CONFLICT,
    message: ({ field }: { field: string }) => `Bàn ăn có ${field} bị trùng`,
  },
  TABLE_NOT_AVAILABLE: {
    status: HttpStatus.CONFLICT,
    message: ({ name, status }: { name: string; status: string }) =>
      `Bàn '${name}' đang ở trạng thái '${status}' và không thể nhận đơn`,
  },
  TABLE_IN_USE: {
    status: HttpStatus.CONFLICT,
    message: ({ name, status }: { name: string; status: string }) =>
      `Không thể xóa bàn '${name}' khi trạng thái là '${status}'`,
  },

  REVIEW_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: ({ id }: { id: string }) =>
      `Đánh giá với ID '${id}' không tồn tại`,
  },
  REVIEW_NOT_OWNER: {
    status: HttpStatus.FORBIDDEN,
    message: 'Bạn chỉ được đánh giá đơn hàng của mình',
  },
  REVIEW_ORDER_NOT_PAID: {
    status: HttpStatus.CONFLICT,
    message: 'Chỉ đánh giá được đơn đã thanh toán',
  },
  REVIEW_WINDOW_CLOSED: {
    status: HttpStatus.CONFLICT,
    message: ({ days }: { days: number }) =>
      `Đã quá ${days} ngày kể từ khi thanh toán nên không thể đánh giá`,
  },
  REVIEW_LOCKED: {
    status: HttpStatus.CONFLICT,
    message: 'Đánh giá đã được căn tin phản hồi nên không thể chỉnh sửa',
  },
} satisfies Record<string, ErrorDefinition>;

export type ErrorCode = keyof typeof ERRORS;
