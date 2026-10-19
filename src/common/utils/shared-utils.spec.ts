import { UnauthorizedException } from '@nestjs/common';

import { authenticatedUserId } from './authenticated-user.util';
import { isDuplicateKeyError } from './mongo-error.util';

const OBJECT_ID = '507f1f77bcf86cd799439011';

describe('authenticatedUserId', () => {
  it('returns the signed identity id', () => {
    expect(authenticatedUserId({ _id: OBJECT_ID })).toBe(OBJECT_ID);
  });

  it('rejects a missing or malformed id with 401 and the default message', () => {
    for (const user of [{ _id: '' }, { _id: 'not-an-object-id' }]) {
      expect(() => authenticatedUserId(user)).toThrow(
        new UnauthorizedException(
          'Thông tin người dùng không hợp lệ hoặc thiếu ID người dùng',
        ),
      );
    }
  });

  it('uses the caller-supplied message', () => {
    expect(() =>
      authenticatedUserId({ _id: '' }, 'Thông tin quản trị viên'),
    ).toThrow(new UnauthorizedException('Thông tin quản trị viên'));
  });
});

describe('isDuplicateKeyError', () => {
  it('recognises MongoDB duplicate key errors only', () => {
    expect(isDuplicateKeyError({ code: 11000, keyPattern: { name: 1 } })).toBe(
      true,
    );
    expect(isDuplicateKeyError({ code: 121 })).toBe(false);
    expect(isDuplicateKeyError(new Error('boom'))).toBe(false);
    expect(isDuplicateKeyError(null)).toBe(false);
    expect(isDuplicateKeyError('11000')).toBe(false);
  });
});
