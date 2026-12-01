# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Envelope validation for the bulk restore of archived work items."""

from rest_framework import serializers

from plane.extended.serializers.issue_bulk_update import BulkUpdateValidationError, parse_issue_ids


class IssueBulkUnarchiveSerializer(serializers.Serializer):
    """Validates ``{issue_ids}``; raises ``BulkUpdateValidationError`` so every 400 carries a stable ``code``."""

    def to_internal_value(self, data):
        if not isinstance(data, dict):
            raise BulkUpdateValidationError("invalid_value", "Request body must be an object")
        return {"issue_ids": parse_issue_ids(data)}
