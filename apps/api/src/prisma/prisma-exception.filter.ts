import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { Prisma } from '../generated/prisma/client';

// Convierte los errores conocidos de Prisma en respuestas HTTP claras
// en lugar de un 500 genérico.
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, message } = this.toHttp(exception);
    response.status(status).json({ statusCode: status, message });
  }

  private toHttp(exception: Prisma.PrismaClientKnownRequestError) {
    switch (exception.code) {
      // Valor repetido en un campo @unique (sku, slug, name...)
      case 'P2002': {
        const fields = this.uniqueFields(exception);
        return {
          status: HttpStatus.CONFLICT,
          message: `Ya existe un registro con ese valor en: ${fields}`,
        };
      }
      // El registro a editar o borrar no existe
      case 'P2025':
        return {
          status: HttpStatus.NOT_FOUND,
          message: 'Registro no encontrado',
        };
      // Referencia a otro registro que no existe (ej. categoryId inválido)
      case 'P2003':
        return {
          status: HttpStatus.BAD_REQUEST,
          message: 'Referencia inválida a otro registro',
        };
      default:
        return {
          status: HttpStatus.INTERNAL_SERVER_ERROR,
          message: 'Error de base de datos',
        };
    }
  }

  // Con el adaptador de Postgres, Prisma solo da el nombre del índice,
  // ej. "products_sku_key" -> "sku"
  private uniqueFields(exception: Prisma.PrismaClientKnownRequestError) {
    const meta = exception.meta as
      | {
          driverAdapterError?: {
            cause?: { table?: string; constraint?: { index?: string } };
          };
        }
      | undefined;
    const cause = meta?.driverAdapterError?.cause;
    const index = cause?.constraint?.index;
    if (!index || !cause?.table) return 'campo único';
    return index.replace(`${cause.table}_`, '').replace(/_key$/, '');
  }
}
