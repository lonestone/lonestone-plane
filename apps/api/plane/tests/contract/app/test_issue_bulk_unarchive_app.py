# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Contract tests for the bulk restore of archived work items (Lonestone extended)."""

from unittest.mock import patch
from uuid import uuid4

import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework import status

from plane.db.models import Issue
from plane.tests.fork_builders import client_for, make_issue, make_project, make_user

SERVICE = "plane.extended.services.issue_bulk_unarchive"


def _url(workspace, project_id):
    return reverse(
        "extended-project-archived-issues-bulk-unarchive",
        kwargs={"slug": workspace.slug, "project_id": project_id},
    )


@pytest.fixture
def project(db, workspace, create_user):
    return make_project(workspace, create_user, "ARCH")


@pytest.fixture
def archived(project):
    return [make_issue(project, f"Archived {index}", archived_at=timezone.now()) for index in range(2)]


@pytest.fixture(autouse=True)
def issue_activity():
    with patch(f"{SERVICE}.issue_activity") as task:
        yield task


def _ids(items):
    return [str(item.id) for item in items]


@pytest.mark.contract
@pytest.mark.django_db
class TestBulkUnarchiveEndpoint:
    @pytest.mark.parametrize("role", [20, 15])
    def test_admins_and_members_restore(self, workspace, project, archived, role):
        client = client_for(make_user(workspace, project, role))

        response = client.post(_url(workspace, project.id), {"issue_ids": _ids(archived)}, format="json")

        assert response.status_code == status.HTTP_200_OK
        assert response.json() == {"restored_issue_ids": _ids(archived)}
        assert not Issue.objects.filter(pk__in=_ids(archived), archived_at__isnull=False).exists()

    def test_guest_is_forbidden(self, workspace, project, archived):
        client = client_for(make_user(workspace, project, 5))

        response = client.post(_url(workspace, project.id), {"issue_ids": _ids(archived)}, format="json")

        assert response.status_code == status.HTTP_403_FORBIDDEN
        assert Issue.objects.filter(pk__in=_ids(archived), archived_at__isnull=False).count() == 2

    def test_unknown_project_is_forbidden(self, session_client, workspace, archived):
        response = session_client.post(_url(workspace, uuid4()), {"issue_ids": _ids(archived)}, format="json")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_work_item_outside_the_archives_is_rejected(self, session_client, workspace, project, archived):
        active = make_issue(project, "Active")

        response = session_client.post(
            _url(workspace, project.id), {"issue_ids": [*_ids(archived), str(active.id)]}, format="json"
        )

        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert response.json()["code"] == "not_found"
        assert Issue.objects.filter(pk__in=_ids(archived), archived_at__isnull=False).count() == 2

    def test_missing_ids_are_rejected(self, session_client, workspace, project):
        response = session_client.post(_url(workspace, project.id), {}, format="json")
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert response.json()["code"] == "issue_ids_required"
