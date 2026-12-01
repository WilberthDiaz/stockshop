import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { verifyPassword } from './password';
import { normalizeEmail, SessionUser } from './session-user';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly jwt: JwtService,
  ) {}

  async login(
    email: string,
    password: string,
  ): Promise<{ token: string; user: SessionUser }> {
    const found = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
    });
    const valid =
      found !== null &&
      found.isActive &&
      (await verifyPassword(password, found.passwordHash));
    // El mismo mensaje en todos los casos: no revela si el correo existe
    if (!valid) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }

    const user: SessionUser = {
      id: found.id,
      name: found.name,
      email: found.email,
      role: found.role,
    };

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
      await this.audit.record(tx, {
        userId: user.id,
        action: 'LOGIN',
        entityType: 'user',
        entityId: user.id,
        summary: 'Inició sesión',
      });
    });

    const token = await this.jwt.signAsync({ sub: user.id });
    return { token, user };
  }
}
