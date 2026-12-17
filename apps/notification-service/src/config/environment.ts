import { BaseEnvironment, createEnvironmentValidator } from '@collector/nest-common';

/** Variables d'environnement de notification-service. */
export class EnvironmentVariables extends BaseEnvironment {
  override PORT: number = 3001;

  override API_PREFIX: string = 'api/notifications';

  override DB_NAME: string = 'notification';
}

export const validateEnvironment = createEnvironmentValidator(EnvironmentVariables);
