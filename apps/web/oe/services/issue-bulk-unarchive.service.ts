/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
import { APIService } from "@/services/api.service";

export class IssueBulkUnarchiveService extends APIService {
  constructor(baseURL?: string) {
    super(baseURL || API_BASE_URL);
  }

  /** Restores archived work items of a project, all or nothing: `ProjectIssueBulkUnarchiveEndpoint` in plane/extended. */
  async bulkUnarchive(
    workspaceSlug: string,
    projectId: string,
    issueIds: string[]
  ): Promise<{ restored_issue_ids: string[] }> {
    return this.post(
      `/api/extended/workspaces/${workspaceSlug}/projects/${projectId}/archived-issues/bulk-unarchive/`,
      { issue_ids: issueIds }
    )
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}

export const issueBulkUnarchiveService = new IssueBulkUnarchiveService();
