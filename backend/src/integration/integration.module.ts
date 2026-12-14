import { Module } from '@nestjs/common';
import { NlpModule } from '../nlp/nlp.module.js';
import { HealthController } from './health.controller.js';
import { IdentitiesController } from './identities.controller.js';
import { NamesController } from './names.controller.js';

@Module({
  imports: [NlpModule],
  controllers: [NamesController, HealthController, IdentitiesController],
})
export class IntegrationModule {}
