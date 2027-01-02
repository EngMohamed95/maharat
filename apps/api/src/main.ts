import { ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common/all-exceptions.filter";
import { trustedProxies } from "./common/client-limits";

export async function createApi() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { abortOnError: false });
  const config = app.get(ConfigService);

  app.set("trust proxy", trustedProxies());
  // Saved whiteboards are larger than the 100kb default.
  app.useBodyParser("json", { limit: "1mb" });
  app.setGlobalPrefix("api");
  app.use(helmet());
  app.use((_req: import("express").Request, res: import("express").Response, next: import("express").NextFunction) => {
    res.setHeader("Cache-Control", "private, no-store");
    next();
  });
  app.use(cookieParser());
  app.enableCors({
    origin: config.getOrThrow<string>("WEB_ORIGIN"),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  // API documentation is a development tool; do not publish the endpoint map.
  if (process.env.NODE_ENV !== "production") {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("Maharat API")
      .setDescription("Local API for the Maharat tutoring marketplace")
      .setVersion("0.1.0")
      .addCookieAuth("maharat_session")
      .build();
    SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, swaggerConfig));
  }

  return app;
}

if (require.main === module) {
  void createApi().then((app) =>
    app.listen(app.get(ConfigService).get<number>("API_PORT", 4000), "127.0.0.1"),
  );
}

