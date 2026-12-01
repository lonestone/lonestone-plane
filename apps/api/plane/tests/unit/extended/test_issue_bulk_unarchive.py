# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import json
from unittest.mock import patch
from uuid import uuid4

import pytest
from django.utils import timezone

from plane.db.models import Issue
from plane.extended.serializers import BulkUpdateValidationError, IssueBulkUnarchiveSerializer
from plane.extended.serializers.issue_bulk_update import MAX_BULK_ISSUES
from plane.extended.services import bulk_unarchive_issues
from plane.tests.fork_builders import make_issue, make_project

SERVICE = "plane.extended.services.issue_bulk_unarchive"


@pytest.fixture
def project(db, workspace, create_user):
    return make_project(workspace, create_user, "ARC")


@pytest.fixture
def other_project(db, workspace, create_user):
    return make_project(workspace, create_user, "OTH")


@pytest.fixture
def issue_activity():
    with patch(f"{SERVICE}.issue_activity") as task:
        yield task


def _archived(project, name):
    return make_issue(project, name, archived_at=timezone.now())


def _run(workspace, project, issue_ids, actor):
    return bulk_unarchive_issues(
        slug=workspace.slug, project_id=project.id, issue_ids=issue_ids, actor=actor, origin="http://testserver"
    )


@pytest.mark.unit
@pytest.mark.django_db
class TestBulkUnarchiveService:
    def test_restores_every_work_item_and_logs_one_activity_each(
        self, workspace, project, create_user, issue_activity, django_capture_on_commit_callbacks
    ):
        issues = [_archived(project, f"Archived {index}") for index in range(3)]
        issue_ids = [str(issue.id) for issue in issues]

        with django_capture_on_commit_callbacks(execute=True):
            result = _run(workspace, project, issue_ids, create_user)

        assert result == {"restored_issue_ids": issue_ids}
        assert not Issue.objects.filter(pk__in=issue_ids, archived_at__isnull=False).exists()
        assert set(Issue.objects.filter(pk__in=issue_ids).values_list("updated_by_id", flat=True)) == {create_user.id}
        assert issue_activity.delay.call_count == 3
        calls = {call.kwargs["issue_id"]: call.kwargs for call in issue_activity.delay.call_args_list}
        assert set(calls) == set(issue_ids)
        for kwargs in calls.values():
            assert kwargs["type"] == "issue.activity.updated"
            assert json.loads(kwargs["requested_data"]) == {"archived_at": None}
            assert json.loads(kwargs["current_instance"])["archived_at"] is not None
            assert kwargs["actor_id"] == str(create_user.id)

    @pytest.mark.parametrize("kind", ["active", "foreign", "deleted", "unknown"])
    def test_one_work_item_outside_the_archives_rejects_the_whole_request(
        self, workspace, project, other_project, create_user, issue_activity, kind
    ):
        archived = _archived(project, "Archived")
        if kind == "unknown":
            other_id = str(uuid4())
        else:
            other = {
                "active": lambda: make_issue(project, "Active"),
                "foreign": lambda: _archived(other_project, "Foreign"),
                "deleted": lambda: make_issue(project, "Deleted", archived_at=timezone.now(), deleted_at=timezone.now()),
            }[kind]()
            other_id = str(other.id)

        with pytest.raises(BulkUpdateValidationError) as error:
            _run(workspace, project, [str(archived.id), other_id], create_user)

        assert error.value.code == "not_found"
        archived.refresh_from_db()
        assert archived.archived_at is not None
        issue_activity.delay.assert_not_called()

    def test_duplicates_are_restored_once(
        self, workspace, project, create_user, issue_activity, django_capture_on_commit_callbacks
    ):
        issue = _archived(project, "Archived")

        with django_capture_on_commit_callbacks(execute=True):
            result = _run(workspace, project, [str(issue.id), str(issue.id)], create_user)

        assert result == {"restored_issue_ids": [str(issue.id)]}
        assert issue_activity.delay.call_count == 1


@pytest.mark.unit
class TestBulkUnarchiveSerializer:
    @pytest.mark.parametrize(
        "data, code",
        [
            ([], "invalid_value"),
            ({}, "issue_ids_required"),
            ({"issue_ids": []}, "issue_ids_required"),
            ({"issue_ids": "not-a-list"}, "invalid_value"),
            ({"issue_ids": ["not-a-uuid"]}, "invalid_value"),
            ({"issue_ids": [str(uuid4()) for _ in range(MAX_BULK_ISSUES + 1)]}, "too_many_issues"),
        ],
    )
    def test_invalid_envelope(self, data, code):
        with pytest.raises(BulkUpdateValidationError) as error:
            IssueBulkUnarchiveSerializer(data=data).is_valid(raise_exception=True)
        assert error.value.code == code

    def test_ids_are_normalized_and_deduplicated(self):
        issue_id = uuid4()
        serializer = IssueBulkUnarchiveSerializer(data={"issue_ids": [str(issue_id).upper(), str(issue_id)]})
        serializer.is_valid(raise_exception=True)
        assert serializer.validated_data == {"issue_ids": [str(issue_id)]}
