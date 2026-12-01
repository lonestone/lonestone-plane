/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { ArchiveRestoreIcon } from "lucide-react";
import { observer } from "mobx-react";
import { useParams } from "react-router";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";
import { useUserPermissions } from "@/hooks/store/user";
import { useBulkRestore } from "./use-bulk-restore";

type Props = {
  issueIds: string[];
  onDone: () => void;
};

/**
 * The only action of the bulk actions bar in a project's archives. Restoring is for project admins and
 * members, as upstream's restore of one work item; it asks for no confirmation, as upstream does not.
 */
export const BulkRestoreAction = observer(function BulkRestoreAction(props: Props) {
  const { issueIds, onDone } = props;
  const { workspaceSlug, projectId } = useParams();
  const { t } = useTranslation();
  const { allowPermissions } = useUserPermissions();
  const restore = useBulkRestore();
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!workspaceSlug || !projectId) return null;
  const canRestore = allowPermissions(
    [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
    EUserPermissionsLevel.PROJECT,
    workspaceSlug,
    projectId
  );
  if (!canRestore) return null;

  const submit = async () => {
    if (issueIds.length === 0) return;
    const ids = [...issueIds];
    setIsSubmitting(true);
    // the restored work items leave the list, and so the selection
    onDone();
    try {
      await restore(workspaceSlug, projectId, ids);
      setToast({
        type: TOAST_TYPE.SUCCESS,
        title: t("bulk_operations.lifecycle.restore.success_title"),
        message: t("bulk_operations.lifecycle.restore.success_message", { count: ids.length }),
      });
    } catch {
      setToast({
        type: TOAST_TYPE.ERROR,
        title: t("bulk_operations.lifecycle.restore.error_title"),
        message: t("bulk_operations.lifecycle.restore.error_message"),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Button
      variant="secondary"
      size="sm"
      prependIcon={<ArchiveRestoreIcon />}
      loading={isSubmitting}
      disabled={isSubmitting}
      onClick={() => void submit()}
    >
      {t("restore")}
    </Button>
  );
});
