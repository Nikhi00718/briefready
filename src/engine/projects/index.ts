import type { ProjectType } from '../types';
import { app } from './app';
import { custom } from './custom';
import { design } from './design';
import type { ProjectTemplate, SlotTemplate } from './types';
import { website } from './website';

export const PROJECTS: Record<ProjectType, ProjectTemplate> = { website, app, design, custom };

export const PROJECT_TYPES: ProjectType[] = ['website', 'app', 'design', 'custom'];

export function template(type: ProjectType): ProjectTemplate {
  return PROJECTS[type] ?? custom;
}

export function slotTemplate(type: ProjectType, slotId: string): SlotTemplate | undefined {
  return template(type).slots.find((s) => s.id === slotId);
}

export type { ProjectTemplate, SlotTemplate } from './types';
