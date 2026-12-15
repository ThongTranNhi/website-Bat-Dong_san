import { Controller, Get, Inject, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public } from '../../identity/index.js';
import { RealEstateError } from '../shared/real-estate-error.js';
import { type ProjectView, toProjectView } from './project-views.js';
import { ProjectsQuery } from './projects.query.js';

const projectSlugSchema = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** Dự án công khai cho trang chủ. Không cần đăng nhập. */
@ApiTags('catalog')
@Public()
@Controller('projects')
export class ProjectsController {
  constructor(
    @Inject(ProjectsQuery) private readonly projects: ProjectsQuery,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Dự án đang hoạt động, theo thứ tự băng chuyền trang chủ',
  })
  async list(): Promise<{ projects: ProjectView[] }> {
    const projects = await this.projects.listActive();
    return { projects: projects.map(toProjectView) };
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Chi tiết dự án theo mã (ví dụ p-1, the-opusk)' })
  async get(
    @Param('slug', { schema: projectSlugSchema }) slug: string,
  ): Promise<ProjectView> {
    const project = await this.projects.findActiveBySlug(slug);
    if (!project) throw new RealEstateError('PROJECT_NOT_FOUND');
    return toProjectView(project);
  }
}
