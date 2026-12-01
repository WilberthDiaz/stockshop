import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './prisma/prisma-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Valida todos los body/query con los decoradores de los DTOs.
  // whitelist: borra campos que no están en el DTO.
  // forbidNonWhitelisted: responde 400 si mandan campos de más.
  // transform: convierte tipos (ej. "5" de la URL a número 5).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  // Lee las cookies (la sesión viaja en la cookie "session")
  app.use(cookieParser());
  app.useGlobalFilters(new PrismaExceptionFilter());

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
