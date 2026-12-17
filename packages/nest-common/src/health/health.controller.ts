import { Public } from '../auth/auth.decorators.js';
import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckResult, HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';

/**
 * Sondes Kubernetes (story technique ST-03).
 * - `/health/live` (liveness) : le processus répond ; aucune dépendance vérifiée.
 * - `/health` (readiness) : le service est prêt à recevoir du trafic ; PostgreSQL répond
 *   (503 sinon, et le pod est retiré du Service sans être redémarré).
 * RabbitMQ n'en fait pas partie : sa panne ne doit pas couper l'API (l'outbox et la file durable
 * absorbent l'indisponibilité) ; elle est suivie par la métrique `rabbitmq_connected`.
 */
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: TypeOrmHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  readiness(): Promise<HealthCheckResult> {
    return this.health.check([() => this.database.pingCheck('database', { timeout: 1500 })]);
  }

  @Get('live')
  @HealthCheck()
  liveness(): Promise<HealthCheckResult> {
    return this.health.check([]);
  }
}
