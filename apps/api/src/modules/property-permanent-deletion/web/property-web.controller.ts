import {
  Controller,
  Get,
  Header,
  Headers,
  NotFoundException,
  Param,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import { PropertyWebRepository } from './property-web.repository';

@Controller('internal/property-retirement/tasks')
export class PropertyWebController {
  constructor(private readonly repository: PropertyWebRepository) {}
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async get(
    @Param('id') id: string,
    @Headers('authorization') authorization?: string,
  ) {
    const task = await this.repository.find(id);
    if (!task) throw new NotFoundException();
    const secret = process.env[task.site.credentialRef];
    const digest = (value: string) =>
      createHash('sha256').update(value).digest();
    if (
      !secret ||
      secret.length < 32 ||
      !timingSafeEqual(digest(authorization ?? ''), digest(`Bearer ${secret}`))
    )
      throw new UnauthorizedException();
    if (!(await this.repository.authority(task))) throw new NotFoundException();
    return {
      payload: task.payload,
      payloadDigest: task.payloadDigest,
      authority: true,
    };
  }
}
