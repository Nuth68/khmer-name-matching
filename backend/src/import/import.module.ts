import { Module } from '@nestjs/common';
import { NlpModule } from '../nlp/nlp.module.js';
import { ImportController } from './import.controller.js';
import { ImportService } from './import.service.js';

@Module({
  imports: [NlpModule],
  controllers: [ImportController],
  providers: [ImportService],
})
export class ImportModule {}
