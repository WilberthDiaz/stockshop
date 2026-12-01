import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { RequestWithUser } from './auth.guard';
import { SessionUser } from './session-user';

// @CurrentUser() user: SessionUser — el usuario que puso AuthGuard
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionUser => {
    const { user } = context.switchToHttp().getRequest<RequestWithUser>();
    return user as SessionUser;
  },
);
