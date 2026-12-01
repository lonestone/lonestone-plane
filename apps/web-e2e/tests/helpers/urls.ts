/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// Dedicated e2e environment, never the dev stack (3000 / 8000):
// - API from docker-compose-e2e.yml (host port 8200), started by tests/global-setup.ts;
// - web dev server on 3200, started by playwright.config.ts and pointed at that API.
export const API_URL = "http://localhost:8200";
export const WEB_URL = "http://localhost:3200";

export function projectIssuesUrl(workspaceSlug: string, projectId: string): string {
  return `/${workspaceSlug}/projects/${projectId}/issues`;
}

export function projectArchivedIssuesUrl(workspaceSlug: string, projectId: string): string {
  return `/${workspaceSlug}/projects/${projectId}/archives/issues`;
}

export function moduleIssuesUrl(workspaceSlug: string, projectId: string, moduleId: string): string {
  return `/${workspaceSlug}/projects/${projectId}/modules/${moduleId}`;
}

export function cycleIssuesUrl(workspaceSlug: string, projectId: string, cycleId: string): string {
  return `/${workspaceSlug}/projects/${projectId}/cycles/${cycleId}`;
}

/** Page of a work item of the fixture project, whose identifier is "BULK" (helpers/plane.ts, createProject). */
export function workItemUrl(workspaceSlug: string, sequenceId: number): string {
  return `/${workspaceSlug}/browse/BULK-${sequenceId}/`;
}

export function projectMembersSettingsUrl(workspaceSlug: string, projectId: string): string {
  return `${WEB_URL}/${workspaceSlug}/settings/projects/${projectId}/members/`;
}

export function draftsUrl(workspaceSlug: string): string {
  return `/${workspaceSlug}/drafts`;
}

export function inboxUrl(workspaceSlug: string): string {
  return `/${workspaceSlug}/notifications/`;
}
