import { Module } from '@nestjs/common';
import { NlpModule } from '../nlp/nlp.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DuplicateMetricsController } from './duplicate-metrics.controller.js';
import { HealthController } from './health.controller.js';
import { IdentitiesController } from './identities.controller.js';
import { IdentitySearchService } from './identity-search.service.js';
import { NamesController } from './names.controller.js';
import { OcrController } from './ocr.controller.js';
import { CloudinaryStorageService } from '../storage/cloudinary-storage.service.js';

@Module({
  imports: [NlpModule],
  controllers: [NamesController, HealthController, IdentitiesController, DuplicateMetricsController, DashboardController, OcrController],
  providers: [IdentitySearchService, CloudinaryStorageService],
})
export class IntegrationModule {}
