import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { BackendRole } from './auth.crypto.js';
import type { AuthenticatedRequest } from './jwt-auth.guard.js';
import { ROLES_KEY } from './roles.decorator.js';

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<BackendRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.user;
    if (!user || !requiredRoles.includes(user.role)) {
      this.logger.warn(
        JSON.stringify({
          event: 'AUTHZ_DENIED',
          userId: user?.id ?? null,
          role: user?.role ?? null,
          requiredRoles,
          path: req.url,
        }),
      );
      throw new ForbiddenException('Insufficient permissions for this operation.');
    }

    return true;
  }
}
