import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { verifyAccessToken } from './auth.crypto.js';
import { AuthService, type PublicUserDto } from './auth.service.js';

export interface AuthenticatedRequest extends Request {
  user: PublicUserDto & { organizationId: string };
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer access token.');
    }

    const token = authHeader.slice(7).trim();
    const claims = verifyAccessToken(token);
    if (!claims) {
      throw new UnauthorizedException('Invalid or expired access token.');
    }

    const activeUser = await this.authService.getActiveUserById(claims.sub);
    (req as AuthenticatedRequest).user = activeUser;
    return true;
  }
}
