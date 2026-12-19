import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AgentService } from './agent.service';
import { QueryDto } from './dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import * as client from '@prisma/client';

@Controller('agent')
@UseGuards(JwtAuthGuard)
export class AgentController {
  constructor(private readonly agentService: AgentService) {}

  @Post('query')
  async executeQuery(
    @Body() queryDto: QueryDto,
    @CurrentUser() user: client.User,
  ) {
    const result = await this.agentService.executeQuery(
      queryDto.projectId,
      queryDto.question,
      user.id,
      queryDto.history,
    );

    return {
      success: true,
      data: result,
    };
  }

  @Get('preview/:projectId/:tableName')
  async previewTable(
    @Param('projectId') projectId: string,
    @Param('tableName') tableName: string,
    @CurrentUser() user: client.User,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = limit ? parseInt(limit, 10) : 10;
    const safeLimit = Math.min(
      Math.max(Number.isNaN(parsedLimit) ? 10 : parsedLimit, 1),
      100,
    );

    const data = await this.agentService.previewTable(
      projectId,
      tableName,
      user.id,
      safeLimit,
    );

    return {
      success: true,
      data,
    };
  }
}
