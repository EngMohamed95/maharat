import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    const url = new URL(process.env.DATABASE_URL!);
    if (url.protocol !== "mysql:" || !url.hostname || !url.username || url.pathname.length < 2)
      throw new Error("Expected a mysql:// connection URL with a database name");
    super({
      adapter: new PrismaMariaDb({
        host: url.hostname, port: Number(url.port || 3306),
        user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
        database: decodeURIComponent(url.pathname.slice(1)),
        connectionLimit: 5, timezone: "+00:00", initSql: "SET time_zone = '+00:00'",
        charset: "utf8mb4",
        ssl: url.searchParams.get("ssl") === "true" ? { rejectUnauthorized: true } : undefined,
      }),
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

