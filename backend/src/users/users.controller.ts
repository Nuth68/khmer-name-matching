import {
  Body,
  Controller,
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

  @Get()
  @ApiOperation({ summary: 'List staff accounts (Admin only)' })
  list(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.users.listUsers(page, limit).then((res) => ({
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
