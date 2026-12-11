import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class SanitizedHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(SanitizedHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const resBody = exception.getResponse();
      const message =
        typeof resBody === 'string'
          ? resBody
          : (resBody as { message?: string | string[] }).message || exception.message;

      if (status >= 500) {
        this.logger.error(`[${request.method}] ${request.url} -> ${status}`, exception.stack);
        response.status(status).json({
          statusCode: status,
          error: 'Internal Server Error',
          message: 'An unexpected error occurred. Please try again shortly.',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      response.status(status).json({
        statusCode: status,
        message,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    this.logger.error(
      `Unhandled error on [${request.method}] ${request.url}`,
      exception instanceof Error ? exception.stack : String(exception),
    );

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'An unexpected server error occurred. Reference support@emperorsmartsolutions.com.',
      timestamp: new Date().toISOString(),
    });
  }
}
