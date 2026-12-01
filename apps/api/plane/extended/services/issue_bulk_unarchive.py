# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Bulk restore of archived work items within a single project.

Does for several work items what upstream's ``IssueArchiveViewSet.unarchive`` does for one:
clears ``archived_at`` and logs a "restored" activity. All or nothing: if one work item is not
an archived work item of the project, nothing is restored, so the web store can take every sent
work item out of the archived list.
"""

import json

from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from django.utils import timezone

from plane.app.serializers import IssueSerializer
from plane.bgtasks.issue_activities_task import issue_activity
from plane.db.models import Issue
from plane.extended.serializers.issue_bulk_update import BulkUpdateValidationError


def bulk_unarchive_issues(*, slug, project_id, issue_ids, actor, origin) -> dict:
    """Restore ``issue_ids`` and return them.

    Raises ``BulkUpdateValidationError("not_found")`` when one of them is not an archived work
    item of the project; nothing is written in that case.
    """
    issue_ids = list(dict.fromkeys(str(issue_id) for issue_id in issue_ids))
    issues = list(
        Issue.objects.filter(
            workspace__slug=slug,
            project_id=project_id,
            pk__in=issue_ids,
            archived_at__isnull=False,
        )
    )
    if len(issues) != len(issue_ids):
        raise BulkUpdateValidationError("not_found", "Some work items were not found in the project archives")

    # the activity compares the work item as it was with the restore, as upstream's unarchive does
    current_instances = {
        str(issue.id): json.dumps(IssueSerializer(issue).data, cls=DjangoJSONEncoder) for issue in issues
    }
    with transaction.atomic():
        Issue.objects.filter(pk__in=issue_ids).update(
            archived_at=None, updated_at=timezone.now(), updated_by_id=actor.id
        )
        # Registered inside the transaction: discarded if it is rolled back.
        transaction.on_commit(
            lambda: _emit_activities(
                current_instances=current_instances, project_id=project_id, actor=actor, origin=origin
            )
        )

    return {"restored_issue_ids": issue_ids}


def _emit_activities(*, current_instances, project_id, actor, origin):
    epoch = int(timezone.now().timestamp())
    for issue_id, current_instance in current_instances.items():
        issue_activity.delay(
            type="issue.activity.updated",
            requested_data=json.dumps({"archived_at": None}),
            actor_id=str(actor.id),
            issue_id=issue_id,
            project_id=str(project_id),
            current_instance=current_instance,
            epoch=epoch,
            notification=True,
            origin=origin,
        )
