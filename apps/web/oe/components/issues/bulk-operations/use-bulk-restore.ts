/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useContext } from "react";
import { runInAction } from "mobx";
import { EIssuesStoreType } from "@plane/types";
import { useIssues } from "@/hooks/store/use-issues";
import { StoreContext } from "@/lib/store-context";
import { issueBulkUnarchiveService } from "@/plane-web/services/issue-bulk-unarchive.service";

/**
 * Restores archived work items optimistically: they leave the archived list at once, as upstream's
 * `restoreIssue` does for one once the API has answered, and come back if the API rejects the request.
 */
export const useBulkRestore = () => {
  const store = useContext(StoreContext);
  const { issues: archivedIssues, issueMap } = useIssues(EIssuesStoreType.ARCHIVED);

  return useCallback(
    async (workspaceSlug: string, projectId: string, issueIds: string[]) => {
      const rootIssues = store.issue.issues;
      const archivedAt = new Map(issueIds.map((issueId) => [issueId, issueMap[issueId]?.archived_at ?? null]));
      runInAction(() => {
        for (const issueId of issueIds) {
          // removed from the list first: the list reads the work item to find its group
          archivedIssues.removeIssueFromList(issueId);
          rootIssues.updateIssue(issueId, { archived_at: null });
        }
      });
      try {
        await issueBulkUnarchiveService.bulkUnarchive(workspaceSlug, projectId, issueIds);
      } catch (error) {
        runInAction(() => {
          for (const issueId of issueIds) {
            rootIssues.updateIssue(issueId, { archived_at: archivedAt.get(issueId) ?? null });
            archivedIssues.addIssueToList(issueId);
          }
        });
        throw error;
      }
    },
    [archivedIssues, issueMap, store]
  );
};
