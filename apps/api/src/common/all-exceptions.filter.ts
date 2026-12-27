import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Request, Response } from "express";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const detail = exception instanceof HttpException ? exception.getResponse() : undefined;
    if (!(exception instanceof HttpException)) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    response.status(status).json({
      statusCode: status,
      error: HttpStatus[status] ?? "Error",
      message:
        typeof detail === "string"
          ? detail
          : typeof detail === "object" && detail && "message" in detail
            ? (detail as { message: unknown }).message
            : process.env.NODE_ENV === "development" && exception instanceof Error
              ? exception.message
              : "An unexpected error occurred",
      ...(status === 409 && detail && typeof detail === "object" && "conflicts" in detail && Array.isArray(detail.conflicts)
        ? { conflicts: detail.conflicts } : {}),
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}

