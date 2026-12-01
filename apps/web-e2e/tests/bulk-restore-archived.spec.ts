/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { Page } from "@playwright/test";
import type { ProjectFixture } from "./fixtures";
import { addMemberWithContext, createWorkItems, expect, fetchWorkItem, stateId, test } from "./fixtures";
import type { TWorkItem } from "./helpers/plane";
import { archiveWorkItem, getArchivedWorkItem } from "./helpers/plane";
import { bulkBar, toggleWorkItem, workItem } from "./helpers/ui";
import { projectArchivedIssuesUrl } from "./helpers/urls";

/** Creates Done work items and archives them through the API. */
async function createArchivedWorkItems(project: ProjectFixture, names: string[]): Promise<TWorkItem[]> {
  const items = await createWorkItems(
    project,
    names.map((name) => ({ name, state_id: stateId(project, "Done") }))
  );
  for (const item of items) {
    // oxlint-disable-next-line no-await-in-loop
    await archiveWorkItem(project.session, project.workspaceSlug, project.projectId, item.id);
  }
  return items;
}

/** Opens the project's archives and selects the given work items. */
async function openAndSelect(page: Page, project: ProjectFixture, items: TWorkItem[]): Promise<void> {
  await page.goto(projectArchivedIssuesUrl(project.workspaceSlug, project.projectId));
  for (const item of items) {
    // oxlint-disable-next-line no-await-in-loop
    await toggleWorkItem(page, item.id);
  }
  await expect(bulkBar(page)).toContainText(`${items.length} selected`);
}

test.describe("bulk restore from the archives", () => {
  test("restores the selected archived work items", async ({ page, project }) => {
    const [first, second, kept] = await createArchivedWorkItems(project, ["Back to work", "Reopened", "Stays"]);

    await openAndSelect(page, project, [first, second]);
    await bulkBar(page).getByRole("button", { name: "Restore", exact: true }).click();

    await expect(page.getByText("2 work items restored")).toBeVisible();
    await expect(bulkBar(page)).toBeHidden();
    for (const item of [first, second]) {
      // oxlint-disable-next-line no-await-in-loop
      await expect(workItem(page, item.id)).toBeHidden();
      // upstream reads a work item that is not archived through the regular endpoint only
      // oxlint-disable-next-line no-await-in-loop
      expect((await fetchWorkItem(project, item)).name).toBe(item.name);
    }
    await expect(workItem(page, kept.id)).toBeVisible();
    const stillArchived = await getArchivedWorkItem(project.session, project.workspaceSlug, project.projectId, kept.id);
    expect(stillArchived.archived_at).toBeTruthy();
  });

  test("offers only Restore in the archives, and leaves the properties read-only", async ({ page, project }) => {
    const items = await createArchivedWorkItems(project, ["Archived"]);

    await openAndSelect(page, project, items);

    await expect(bulkBar(page).getByRole("button", { name: "Restore", exact: true })).toBeEnabled();
    for (const name of ["State", "Priority", "Archive", "Delete"]) {
      // oxlint-disable-next-line no-await-in-loop
      await expect(bulkBar(page).getByRole("button", { name, exact: true })).toHaveCount(0);
    }
  });

  test("a project member can restore", async ({ browser, project }) => {
    const items = await createArchivedWorkItems(project, ["Archived by admin"]);
    const { context } = await addMemberWithContext(browser, project);
    const page = await context.newPage();

    await openAndSelect(page, project, items);
    await bulkBar(page).getByRole("button", { name: "Restore", exact: true }).click();

    await expect(page.getByText("1 work item restored")).toBeVisible();
    expect((await fetchWorkItem(project, items[0])).name).toBe("Archived by admin");

    await context.close();
  });
});
