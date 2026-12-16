import { SetMetadata } from '@nestjs/common';
import type { BackendRole } from './auth.crypto.js';

export const ROLES_KEY = 'k_id_roles';
export const Roles = (...roles: BackendRole[]) => SetMetadata(ROLES_KEY, roles);
