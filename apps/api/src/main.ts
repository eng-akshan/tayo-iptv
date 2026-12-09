import "reflect-metadata";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { json } from "express";
import { AppModule } from "./app.module";

async function bootstrap() {
  const required = [
    "DATABASE_URL",
    "REDIS_URL",
    "JWT_ACCESS_SECRET",
    "JWT_REFRESH_SECRET",
    "PLAYBACK_TOKEN_SECRET",
  ];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length)
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`,
    );
  const app = await NestFactory.create(AppModule, {
    cors: false,
    bodyParser: false,
  });
  app.use(
    json({
      limit: "1mb",
      verify: (request: any, _response, buffer) => {
        request.rawBody = Buffer.from(buffer);
      },
    }),
  );
  app.setGlobalPrefix("api/v1");
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cookieParser());
  app.enableCors({
    origin: process.env.PUBLIC_BASE_URL || "http://localhost:8080",
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks();
  await app.listen(Number(process.env.API_PORT || 3000), "0.0.0.0");
}
bootstrap();
