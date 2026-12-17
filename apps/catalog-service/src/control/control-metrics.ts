import { METRICS_REGISTRY } from '@collector/nest-common';
import { Inject, Injectable } from '@nestjs/common';
import { Counter, type Registry } from 'prom-client';
import type { ControlReason } from '../articles/article-status.js';

/**
 * Métriques métier du contrôle automatique, exposées sur /metrics :
 * taux de publication, de refus et de revue manuelle, motifs de refus les plus fréquents.
 */
@Injectable()
export class ControlMetrics {
  private readonly decisions: Counter<'status'>;
  private readonly reasons: Counter<'reason'>;

  constructor(@Inject(METRICS_REGISTRY) registry: Registry) {
    this.decisions = new Counter({
      name: 'catalog_article_control_total',
      help: 'Articles contrôlés, par décision (PUBLISHED, REFUSED, MANUAL_REVIEW)',
      labelNames: ['status'],
      registers: [registry],
    });
    this.reasons = new Counter({
      name: 'catalog_article_control_reasons_total',
      help: 'Motifs émis par le contrôle automatique',
      labelNames: ['reason'],
      registers: [registry],
    });
  }

  record(status: string, reasons: readonly ControlReason[]): void {
    this.decisions.inc({ status });
    for (const reason of reasons) {
      this.reasons.inc({ reason });
    }
  }
}
