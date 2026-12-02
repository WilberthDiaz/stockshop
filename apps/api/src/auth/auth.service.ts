import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuditService } from '../audit/audit.service';
import { Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { verifyPassword } from './password';
import {
  normalizeEmail,
  normalizePhone,
  SessionUser,
  sessionHours,
} from './session-user';

// El mismo mensaje en todos los casos: no revela si la cuenta existe
const BAD_LOGIN = 'Teléfono, correo o contraseña incorrectos';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly jwt: JwtService,
  ) {}

  async login(
    identifier: string,
    password: string,
  ): Promise<{ token: string; maxAgeMs: number; user: SessionUser }> {
    const where = this.whereFor(identifier);
    if (!where) throw new UnauthorizedException(BAD_LOGIN);

    const found = await this.prisma.user.findUnique({ where });
    const valid =
      found !== null &&
      found.isActive &&
      (await verifyPassword(password, found.passwordHash));
    if (!valid) throw new UnauthorizedException(BAD_LOGIN);

    const user: SessionUser = {
      id: found.id,
      name: found.name,
      email: found.email,
      phone: found.phone,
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

    return { ...(await this.issueSession(user)), user };
  }

  // Token y duración de la cookie según el rol. También lo usa el registro
  // de clientes (al pedir su primer servicio quedan conectados).
  async issueSession(user: {
    id: number;
    role: Role;
  }): Promise<{ token: string; maxAgeMs: number }> {
    const hours = sessionHours(user.role);
    const token = await this.jwt.signAsync(
      { sub: user.id },
      { expiresIn: `${hours}h` },
    );
    return { token, maxAgeMs: hours * 60 * 60 * 1000 };
  }

  private whereFor(
    identifier: string,
  ): { email: string } | { phone: string } | null {
    if (identifier.includes('@')) return { email: normalizeEmail(identifier) };
    const phone = normalizePhone(identifier);
    return phone ? { phone } : null;
  }
}
