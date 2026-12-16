import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { REFRESH_TOKEN_TTL_DAYS } from './auth.crypto.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard, type AuthenticatedRequest } from './jwt-auth.guard.js';

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return undefined;
}

function setSessionCookies(res: Response, refreshToken: string): void {
  const maxAgeMs = REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;
  const secure = process.env.NODE_ENV === 'production';
  const csrfToken = randomBytes(16).toString('hex');

  res.cookie('refresh_token', refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: maxAgeMs,
  });
  res.cookie('csrf_token', csrfToken, {
    httpOnly: false,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
  });
}

function clearSessionCookies(res: Response): void {
  res.clearCookie('refresh_token', { path: '/api/v1/auth' });
  res.clearCookie('csrf_token', { path: '/' });
}

function verifyCsrfIfPresent(req: Request): void {
  const csrfCookie = readCookie(req, 'csrf_token');
  const csrfHeader = req.headers['x-csrf-token'];
  if (csrfCookie && typeof csrfHeader === 'string' && csrfHeader !== csrfCookie) {
    throw new UnauthorizedException('Invalid CSRF token.');
  }
}

@ApiTags('Auth')
@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Authenticate active account and issue JWT + refresh cookie' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['email', 'password'],
      properties: {
        email: { type: 'string', example: 'admin@example.org' },
        password: { type: 'string', example: 'StrongPass123!' },
      },
    },
  })
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.login(body);
    setSessionCookies(res, result.refreshToken);
    return {
      success: true,
      data: {
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
        user: result.user,
      },
    };
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rotate refresh session and issue a new access JWT' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    verifyCsrfIfPresent(req);
    const rawRefresh = readCookie(req, 'refresh_token');
    const result = await this.auth.refresh(rawRefresh);
    setSessionCookies(res, result.refreshToken);
    return {
      success: true,
      data: {
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
        user: result.user,
      },
    };
  }

  @Post('logout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Revoke refresh session and clear cookies' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    verifyCsrfIfPresent(req);
    const rawRefresh = readCookie(req, 'refresh_token');
    const data = await this.auth.logout(rawRefresh);
    clearSessionCookies(res);
    return { success: true, data };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user profile' })
  @ApiOkResponse({ description: 'Current active user.' })
  me(@Req() req: AuthenticatedRequest) {
    const { organizationId: _org, ...publicUser } = req.user;
    return { success: true, data: publicUser };
  }
}
