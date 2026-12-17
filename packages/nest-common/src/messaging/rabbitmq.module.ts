import { DynamicModule, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { BaseEnvironment } from '../environment.js';
import { RABBITMQ_OPTIONS, RabbitMqClient, type RabbitMqOptions } from './rabbitmq.client.js';

type RabbitMqEnvironment = Pick<BaseEnvironment, 'RABBITMQ_URL' | 'RABBITMQ_EXCHANGE'>;

/** Client RabbitMQ partagé par l'application (global). */
@Module({})
export class RabbitMqModule {
  static forRoot(options: RabbitMqOptions): DynamicModule {
    return {
      module: RabbitMqModule,
      global: true,
      providers: [{ provide: RABBITMQ_OPTIONS, useValue: options }, RabbitMqClient],
      exports: [RabbitMqClient],
    };
  }

  /** Options lues dans les variables RABBITMQ_URL et RABBITMQ_EXCHANGE de BaseEnvironment. */
  static forRootFromConfig(): DynamicModule {
    return {
      module: RabbitMqModule,
      global: true,
      providers: [
        {
          provide: RABBITMQ_OPTIONS,
          inject: [ConfigService],
          useFactory: (config: ConfigService<RabbitMqEnvironment, true>): RabbitMqOptions => ({
            url: config.get('RABBITMQ_URL', { infer: true }),
            exchange: config.get('RABBITMQ_EXCHANGE', { infer: true }),
          }),
        },
        RabbitMqClient,
      ],
      exports: [RabbitMqClient],
    };
  }
}
