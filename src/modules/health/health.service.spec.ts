import { ServiceUnavailableException } from '@nestjs/common';
import type { Connection } from 'mongoose';

import type { RedisService } from '../redis/redis.service';
import { HealthService } from './health.service';

describe('HealthService', () => {
  const build = (mongo: boolean, redis: boolean) =>
    new HealthService(
      { readyState: mongo ? 1 : 0 } as unknown as Connection,
      { isReady: () => redis } as unknown as RedisService,
    );

  it('liveness luôn ok', () => {
    expect(build(false, false).getLiveness()).toEqual({
      status: 'ok',
      service: 'canteen',
    });
  });

  it('ready khi MongoDB và Redis đều hoạt động', () => {
    expect(build(true, true).getReadiness()).toEqual({
      status: 'ok',
      service: 'canteen',
      dependencies: { mongodb: 'up', redis: 'up' },
    });
  });

  it.each([
    [false, true],
    [true, false],
  ])('trả 503 khi mongo=%s, redis=%s', (mongo, redis) => {
    expect(() => build(mongo, redis).getReadiness()).toThrow(
      ServiceUnavailableException,
    );
  });
});
