import { Module } from '@nestjs/common';
import { NlpModule } from '../nlp/nlp.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DuplicateMetricsController } from './duplicate-metrics.controller.js';
import { HealthController } from './health.controller.js';
import { IdentitiesController } from './identities.controller.js';
import { NamesController } from './names.controller.js';

@Module({
  imports: [NlpModule],
  controllers: [NamesController, HealthController, IdentitiesController, DuplicateMetricsController, DashboardController],
})
export class IntegrationModule {}
