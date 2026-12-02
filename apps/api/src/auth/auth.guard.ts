import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_COOKIE } from './session-cookie';
import { SessionUser } from './session-user';

export type RequestWithUser = Request & { user?: SessionUser };

// Deja pasar solo a quien trae una sesión válida de un usuario activo.
// Consulta la base en cada petición: si el superusuario desactiva a alguien
// o le cambia el rol, aplica de inmediato aunque su token siga vigente.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    const token = (req.cookies as Record<string, string> | undefined)?.[
      SESSION_COOKIE
    ];
    if (!token) {
      throw new UnauthorizedException('Inicia sesión para continuar');
    }

    let userId: number;
    try {
      const payload = await this.jwt.verifyAsync<{ sub: number }>(token);
      userId = payload.sub;
    } catch {
      throw new UnauthorizedException('Tu sesión venció. Vuelve a entrar.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Inicia sesión para continuar');
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };
    return true;
  }
}
