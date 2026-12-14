
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import { ApiExceptionFilter } from './http/api-exception.filter.js';
import { setupSwagger } from './swagger.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  app.useGlobalFilters(new ApiExceptionFilter());
  setupSwagger(app);

  const port = process.env.PORT ?? 3000;

  await app.listen(port, '0.0.0.0');

  console.log(`\x1b[1;32m🚀 Your api is on the way bruh: http://localhost:${port}\x1b[0m`);
  console.log(`\x1b[1;32m📚 Swagger: http://localhost:${port}/api\x1b[0m`);
}

await bootstrap();
