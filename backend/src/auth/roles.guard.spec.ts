import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import type { BackendRole } from './auth.crypto.js';
import { RolesGuard } from './roles.guard.js';

function createContext(role: BackendRole | undefined): ExecutionContext {
  return {
    getHandler: () => (() => undefined),
    getClass: () => class TestController {},
    switchToHttp: () => ({
      getRequest: () => ({
        url: '/api/v1/users',
        user: role ? { id: 'u1', role } : undefined,
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  it('allows matching role and rejects non-matching roles with 403', () => {
    const reflector = {
      getAllAndOverride: () => ['ADMIN'] as BackendRole[],
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(createContext('ADMIN'))).toBe(true);
    expect(() => guard.canActivate(createContext('REVIEWER'))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(createContext('VIEWER'))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(createContext(undefined))).toThrow(ForbiddenException);
  });
});
