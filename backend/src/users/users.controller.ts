import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { UsersService } from './users.service.js';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPERADMIN', 'ADMIN')
@Controller('api/v1/users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Patch('me')
  @Roles('SUPERADMIN', 'ADMIN', 'REVIEWER', 'VIEWER')
  @ApiOperation({ summary: 'Update the signed-in account profile' })
  @ApiBody({ schema: { type: 'object', required: ['fullName', 'email'], properties: {
    fullName: { type: 'string', maxLength: 120 },
    email: { type: 'string', format: 'email' },
    jobTitle: { type: 'string', maxLength: 120, nullable: true },
    phone: { type: 'string', maxLength: 32, nullable: true },
    profileImageDataUrl: { type: 'string', nullable: true },
  } } })
  async updateMe(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    return { success: true, data: await this.users.updateOwnProfile(req.user.id, req.user.organizationId, body) };
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPERADMIN')
  @ApiOperation({ summary: 'Create an active staff account (Super Admin only)' })
  @ApiBody({ schema: { type: 'object', required: ['fullName', 'email', 'password', 'role'], properties: {
    fullName: { type: 'string' }, email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 12 },
    role: { type: 'string', enum: ['ADMIN', 'REVIEWER', 'VIEWER'] },
    profileImageDataUrl: { type: 'string', nullable: true, description: 'Optional PNG, JPEG, or WebP data URL (max 2 MB).' },
  } } })
  async create(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    return { success: true, data: await this.users.createUser(body, req.user.organizationId, req.user.id) };
  }

  @Get()
  @ApiOperation({ summary: 'List staff accounts (Admin only)' })
  list(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
  ) {
    return this.users.listUsers(page, limit, search, role, status).then((res) => ({
      success: true,
      data: res.data,
      meta: res.meta,
    }));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get staff account by ID (Admin only)' })
  async getOne(@Param('id') id: string) {
    return { success: true, data: await this.users.getUserById(id) };
  }

  @Patch(':id')
  @Roles('SUPERADMIN')
  @ApiOperation({ summary: 'Edit a staff account (Super Admin only)' })
  @ApiBody({ schema: { type: 'object', required: ['fullName', 'email', 'role'], properties: {
    fullName: { type: 'string' }, email: { type: 'string', format: 'email' },
    role: { type: 'string', enum: ['ADMIN', 'REVIEWER', 'VIEWER'] },
    password: { type: 'string', minLength: 12, maxLength: 128, description: 'Optional new password.' },
    profileImageDataUrl: { type: 'string', nullable: true, description: 'Optional PNG, JPEG, or WebP data URL; null restores the default.' },
  } } })
  async update(@Param('id') id: string, @Req() req: AuthenticatedRequest, @Body() body: unknown) {
    return { success: true, data: await this.users.updateUser(id, body, req.user.id) };
  }

  @Delete(':id')
  @Roles('SUPERADMIN')
  @ApiOperation({ summary: 'Deactivate and hide a staff account (Super Admin only)' })
  async remove(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return { success: true, data: await this.users.deleteUser(id, req.user.id) };
  }

  @Post(':id/approve')
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve pending account as Viewer (Admin only)' })
  @ApiBody({ schema: { type: 'object', required: ['reason'], properties: { reason: { type: 'string' } } } })
  async approve(@Param('id') id: string, @Req() req: AuthenticatedRequest, @Body() body: unknown) {
    return { success: true, data: await this.users.approveUser(id, req.user.id, body) };
  }

  @Post(':id/reject')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reject pending account (Admin only)' })
  @ApiBody({ schema: { type: 'object', required: ['reason'], properties: { reason: { type: 'string' } } } })
  async reject(@Param('id') id: string, @Req() req: AuthenticatedRequest, @Body() body: unknown) {
    return { success: true, data: await this.users.rejectUser(id, req.user.id, body) };
  }

  @Post(':id/suspend')
  @HttpCode(200)
  @ApiOperation({ summary: 'Suspend active account and revoke sessions (Admin only)' })
  @ApiBody({ schema: { type: 'object', required: ['reason'], properties: { reason: { type: 'string' } } } })
  async suspend(@Param('id') id: string, @Req() req: AuthenticatedRequest, @Body() body: unknown) {
    return { success: true, data: await this.users.suspendUser(id, req.user.id, body) };
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reactivate suspended account (Admin only)' })
  @ApiBody({ schema: { type: 'object', required: ['reason'], properties: { reason: { type: 'string' } } } })
  async reactivate(@Param('id') id: string, @Req() req: AuthenticatedRequest, @Body() body: unknown) {
    return { success: true, data: await this.users.reactivateUser(id, req.user.id, body) };
  }

  @Patch(':id/role')
  @ApiOperation({ summary: 'Change user role (Admin only)' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['role'],
      properties: {
        role: { type: 'string', enum: ['SUPERADMIN', 'ADMIN', 'REVIEWER', 'VIEWER'] },
        reason: { type: 'string' },
      },
    },
  })
  async changeRole(@Param('id') id: string, @Req() req: AuthenticatedRequest, @Body() body: unknown) {
    return { success: true, data: await this.users.changeUserRole(id, req.user.id, body) };
  }
}
