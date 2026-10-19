/** Lỗi MongoDB khi vi phạm chỉ mục unique (mã 11000). */
export interface MongoDuplicateKeyError {
  code: 11000;
  keyPattern?: Record<string, number>;
}

export function isDuplicateKeyError(
  error: unknown,
): error is MongoDuplicateKeyError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}
