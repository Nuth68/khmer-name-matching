
import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';
import { AppModule, ObserveInstrument } from './app.module.js';
import { ApiExceptionFilter } from './http/api-exception.filter.js';
import { setupSwagger } from './swagger.js';

async function bootstrap() {
  if (process.env.DYNO && (process.env.JWT_SECRET?.trim().length ?? 0) < 32) {
    throw new Error('Set a unique JWT_SECRET of at least 32 characters in the Heroku API app.');
  }

  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    bodyParser: false,
  });

  app.use(json({ limit: '3mb' }));
  app.use(urlencoded({ extended: true, limit: '3mb' }));

  app.useGlobalFilters(new ApiExceptionFilter());
  setupSwagger(app);

  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  await app.listen(port, '0.0.0.0');

  console.log(`\x1b[1;32m🚀 Your api is on the way bruh: http://localhost:${port}\x1b[0m`);
  console.log(`\x1b[1;32m📚 Swagger: http://localhost:${port}/api\x1b[0m`);
}

await bootstrap();
