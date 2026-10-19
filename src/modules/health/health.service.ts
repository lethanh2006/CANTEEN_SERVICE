import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { type Connection, ConnectionStates } from 'mongoose';

import { RedisService } from '../redis/redis.service';

export interface Health {
  status: 'ok' | 'error';
  service: 'canteen';
  dependencies?: Record<string, 'up' | 'down'>;
}

@Injectable()
export class HealthService {
  constructor(
    @InjectConnection() private readonly mongo: Connection,
    private readonly redis: RedisService,
  ) {}

  getLiveness(): Health {
    return { status: 'ok', service: 'canteen' };
  }

  getReadiness(): Health {
    const dependencies: Record<string, 'up' | 'down'> = {
      mongodb:
        this.mongo.readyState === ConnectionStates.connected ? 'up' : 'down',
      redis: this.redis.isReady() ? 'up' : 'down',
    };
    const ready = Object.values(dependencies).every((state) => state === 'up');
    const result: Health = {
      status: ready ? 'ok' : 'error',
      service: 'canteen',
      dependencies,
    };
    if (!ready) throw new ServiceUnavailableException(result);
    return result;
  }
}
