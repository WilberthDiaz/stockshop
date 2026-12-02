import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from './auth.guard';

// Como AuthGuard, pero sin sesión (o con una vencida) deja pasar con
// req.user vacío. Para rutas públicas que se comportan distinto con sesión,
// como pedir un servicio: sin cuenta se registra, con cuenta no.
@Injectable()
export class OptionalAuthGuard extends AuthGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      return await super.canActivate(context);
    } catch (error) {
      if (error instanceof UnauthorizedException) return true;
      throw error;
    }
  }
}
