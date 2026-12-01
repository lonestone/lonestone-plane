/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useContext } from "react";
import { EIssuesStoreType } from "@plane/types";
import { IssuesStoreContext } from "@/hooks/use-issue-layout-store";
import { useBulkOperationStatus } from "./use-bulk-operation-status";

/**
 * Whether archived work items can be selected for a bulk restore. Upstream shows the selection
 * checkboxes only to users who can edit a work item's properties, which the archived list forbids to
 * everyone: this lets them be selected while their properties stay read-only. Must be called from an
 * observer component.
 */
export const useCanSelectArchivedWorkItems = (): boolean => {
  const storeType = useContext(IssuesStoreContext);
  const isBulkOperationsEnabled = useBulkOperationStatus();
  return storeType === EIssuesStoreType.ARCHIVED && isBulkOperationsEnabled;
};
