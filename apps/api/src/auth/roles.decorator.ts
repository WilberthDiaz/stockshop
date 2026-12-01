import { SetMetadata } from '@nestjs/common';
import { Role } from '../generated/prisma/client';

export const ROLES_KEY = 'roles';

// @Roles('SUPERADMIN') sobre un controlador o ruta: solo esos roles entran
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
