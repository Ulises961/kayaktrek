"""M44: gear types match a group requirement to the gear that can cover it.

A gear type is personal or shareable. A requirement and an item each carry one, and a requirement
is covered only by a shareable item of its own type: the spare paddle by a paddle, never by a tow
line. Personal gear stays on the paddler's own kit. Users may create types; two people typing the
same name get the same type.
"""
import importlib.util
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

import pytest
import uuid_extension
from sqlalchemy import select

from Api.database import db as _db
from Models.catalog_item import CatalogItem
from Models.gear_type import GearType
from Models.item import Item
from Models.requirement_contribution import RequirementContribution
from Models.trip_requirement import TripRequirement
from Resources.catalog_item_resource import CATALOG_ITEM_ENDPOINT
from Resources.gear_type_resource import GEAR_TYPE_ENDPOINT
from Resources.inventory_resource import INVENTORY_ENDPOINT
from Resources.item_resource import ITEM_ENDPOINT
from Resources.mobile_sync_resource import MOBILE_SYNC_ENDPOINT
from Resources.trip_resource import TRIP_ENDPOINT

_MIGRATION = (
    Path(__file__).resolve().parents[1] / "alembic" / "versions" / "c3a7e91d4b20_m44_gear_types.py"
)


def _load_migration():
    spec = importlib.util.spec_from_file_location("_gear_type_migration", _MIGRATION)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _gear_types(client):
    response = client.get(GEAR_TYPE_ENDPOINT)
    assert response.status_code == 200
    return {gear_type["slug"]: gear_type for gear_type in response.json}


def _type_id(client, slug):
    return _gear_types(client)[slug]["id"]


def _create_item(client, headers, name, gear_type_id=None, status="owned"):
    payload = {"name": name, "status": status}
    if gear_type_id is not None:
        payload["gearTypeId"] = gear_type_id
    response = client.post(f"{ITEM_ENDPOINT}/create", headers=headers, json=payload)
    assert response.status_code == 201, response.data
    return response.json


def _add_requirement(client, headers, inventory_id, name, gear_type_id=None):
    payload = {"name": name}
    if gear_type_id is not None:
        payload["gearTypeId"] = gear_type_id
    return client.post(f"{INVENTORY_ENDPOINT}/{inventory_id}/requirements", headers=headers, json=payload)


def _contribute(client, headers, inventory_id, requirement_id, item_id):
    return client.post(
        f"{INVENTORY_ENDPOINT}/{inventory_id}/requirements/{requirement_id}/contribute",
        headers=headers,
        json={"itemId": item_id},
    )


def _requirement_named(trip, name):
    rows = _db.session.execute(
        select(TripRequirement).where(
            TripRequirement.inventory_id == UUID(trip["inventory"]["id"]), TripRequirement.name == name
        )
    ).scalars().all()
    assert len(rows) == 1
    return rows[0]


def _session_still_usable():
    assert _db.session.execute(select(GearType.id).limit(1)).first() is not None


# ---------------------------------------------------------------------------
# Listing and creating types
# ---------------------------------------------------------------------------

def test_lists_the_seeded_types_with_their_nature_and_category_to_anyone(client):
    gear_types = _gear_types(client)

    assert gear_types["paddle"]["nature"] == "shareable"
    assert gear_types["paddle"]["category"]["slug"] == "gear"
    assert gear_types["tow_line"]["nature"] == "shareable"
    assert gear_types["spray_deck"]["nature"] == "personal"
    assert gear_types["first_aid_kit"]["category"]["slug"] == "first_aid"


def test_a_paddler_creates_a_type_with_its_nature(client, auth_headers, category_ids):
    response = client.post(
        f"{GEAR_TYPE_ENDPOINT}/create",
        headers=auth_headers,
        json={"name": "Throw bag", "nature": "shareable", "categoryId": category_ids["gear"]},
    )

    assert response.status_code == 201, response.data
    created = _gear_types(client)["throw_bag"]
    assert created["name"] == "Throw bag"
    assert created["nature"] == "shareable"
    assert created["category"]["slug"] == "gear"


def test_the_same_name_typed_again_finds_the_existing_type(client, auth_headers, auth_headers_2):
    first = client.post(
        f"{GEAR_TYPE_ENDPOINT}/create", headers=auth_headers, json={"name": "Snorkel", "nature": "personal"}
    )
    again = client.post(
        f"{GEAR_TYPE_ENDPOINT}/create", headers=auth_headers_2, json={"name": "  SNORKEL ", "nature": "shareable"}
    )

    assert first.status_code == 201
    assert again.status_code == 200
    assert again.json["id"] == first.json["id"]
    # The type keeps the nature it was created with.
    assert again.json["nature"] == "personal"
    assert _db.session.query(GearType).filter(GearType.slug == "snorkel").count() == 1


def test_a_seeded_name_typed_differently_finds_the_seeded_type(client, auth_headers):
    response = client.post(
        f"{GEAR_TYPE_ENDPOINT}/create", headers=auth_headers, json={"name": "pfd (Buoyancy Aid)", "nature": "shareable"}
    )

    assert response.status_code == 200
    assert response.json["slug"] == "pfd"


def test_creating_a_type_needs_a_session(client):
    response = client.post(f"{GEAR_TYPE_ENDPOINT}/create", json={"name": "Kite", "nature": "shareable"})

    assert response.status_code in (401, 403)
    assert _db.session.query(GearType).filter(GearType.slug == "kite").count() == 0


@pytest.mark.parametrize(
    "payload",
    [
        {"name": "Kite", "nature": "borrowed"},
        {"name": "Kite"},
        {"name": "   ", "nature": "shareable"},
        {"name": "<>/!", "nature": "shareable"},
    ],
)
def test_refuses_a_type_without_a_usable_name_or_nature(client, auth_headers, payload):
    response = client.post(f"{GEAR_TYPE_ENDPOINT}/create", headers=auth_headers, json=payload)

    assert response.status_code in (400, 422)
    assert _db.session.query(GearType).filter(GearType.slug == "kite").count() == 0
    _session_still_usable()


@pytest.mark.parametrize(
    "name",
    [
        pytest.param("K" * 101, id="longer than 100 characters"),
        pytest.param("--- / ---", id="punctuation only"),
        # Passes the schema's letter check, but neither letter decomposes to ASCII, so the
        # name would file under an empty slug.
        pytest.param("ØÆ", id="no ASCII slug"),
    ],
)
def test_refuses_a_name_that_cannot_file_a_type(client, auth_headers, name):
    types_before = _db.session.query(GearType).count()

    response = client.post(f"{GEAR_TYPE_ENDPOINT}/create", headers=auth_headers, json={"name": name, "nature": "shareable"})

    assert response.status_code in (400, 422)
    assert _db.session.query(GearType).count() == types_before
    _session_still_usable()


# ---------------------------------------------------------------------------
# Items
# ---------------------------------------------------------------------------

def test_an_item_takes_its_type_and_the_type_s_category(client, auth_headers):
    item = _create_item(client, auth_headers, "Werner Cyprus 210", _type_id(client, "paddle"))

    assert item["gearType"]["slug"] == "paddle"
    assert item["category"]["slug"] == "gear"


def test_changing_an_item_s_type_changes_its_category(client, auth_headers):
    item = _create_item(client, auth_headers, "Orange bag", _type_id(client, "dry_bag"))

    response = client.patch(
        f"{ITEM_ENDPOINT}/{item['id']}", headers=auth_headers, json={"gearTypeId": _type_id(client, "first_aid_kit")}
    )

    assert response.status_code == 200, response.data
    stored = _db.session.get(Item, UUID(item["id"]))
    _db.session.refresh(stored)
    assert stored.gear_type.slug == "first_aid_kit"
    assert stored.category.slug == "first_aid"


@pytest.mark.parametrize(
    "gear_type_id",
    [
        pytest.param(str(uuid_extension.uuid7()), id="names no type"),
        pytest.param("not-a-uuid", id="not an id at all"),
    ],
)
def test_an_unknown_type_is_refused_and_the_item_left_alone(client, auth_headers, gear_type_id):
    item = _create_item(client, auth_headers, "Mystery", _type_id(client, "paddle"))

    response = client.patch(f"{ITEM_ENDPOINT}/{item['id']}", headers=auth_headers, json={"gearTypeId": gear_type_id})

    assert response.status_code == 400
    stored = _db.session.get(Item, UUID(item["id"]))
    _db.session.refresh(stored)
    assert stored.gear_type.slug == "paddle"
    _session_still_usable()


def test_clearing_an_item_s_type_keeps_the_category_it_was_filed_under(client, auth_headers):
    item = _create_item(client, auth_headers, "Old paddle", _type_id(client, "paddle"))

    response = client.patch(f"{ITEM_ENDPOINT}/{item['id']}", headers=auth_headers, json={"gearTypeId": None})

    assert response.status_code == 200, response.data
    assert response.json["gearType"] is None
    stored = _db.session.get(Item, UUID(item["id"]))
    _db.session.refresh(stored)
    assert stored.gear_type_id is None
    assert stored.category.slug == "gear"


# ---------------------------------------------------------------------------
# Requirements
# ---------------------------------------------------------------------------

def test_a_requirement_takes_a_shareable_type_and_its_category(client, auth_headers, trip_w_o_itinerary):
    inventory_id = trip_w_o_itinerary["inventory"]["id"]

    response = _add_requirement(client, auth_headers, inventory_id, "Second tow line", _type_id(client, "tow_line"))

    assert response.status_code == 201, response.data
    assert response.json["gearType"]["slug"] == "tow_line"
    assert response.json["category"] == "gear"


def test_a_requirement_refuses_a_personal_type(client, auth_headers, trip_w_o_itinerary):
    inventory_id = trip_w_o_itinerary["inventory"]["id"]

    response = _add_requirement(client, auth_headers, inventory_id, "Everyone's spray deck", _type_id(client, "spray_deck"))

    assert response.status_code == 400
    assert "personal" in response.json["message"].lower()
    rows = _db.session.query(TripRequirement).filter_by(name="Everyone's spray deck").count()
    assert rows == 0
    _session_still_usable()


def test_a_new_trip_s_default_requirements_carry_their_types(trip_w_o_itinerary):
    assert _requirement_named(trip_w_o_itinerary, "Spare paddle (split)").gear_type.slug == "paddle"
    assert _requirement_named(trip_w_o_itinerary, "Group tow line").gear_type.slug == "tow_line"
    # A permit is a document, not gear: it stays untyped.
    assert _requirement_named(trip_w_o_itinerary, "Permits / licences").gear_type is None


def test_the_default_kit_seeded_into_the_closet_carries_its_types(client, auth_headers, trip_w_o_itinerary):
    closet = {item["name"]: item for item in client.get(f"{ITEM_ENDPOINT}/all", headers=auth_headers).json}

    assert closet["Paddle"]["gearType"]["slug"] == "paddle"
    assert closet["Spray deck"]["gearType"]["nature"] == "personal"


# ---------------------------------------------------------------------------
# Contributing
# ---------------------------------------------------------------------------

def test_a_shareable_item_of_the_requirement_s_type_covers_it(client, auth_headers, trip_w_o_itinerary):
    inventory_id = trip_w_o_itinerary["inventory"]["id"]
    requirement = _requirement_named(trip_w_o_itinerary, "Spare paddle (split)")
    spare = _create_item(client, auth_headers, "Old split paddle", _type_id(client, "paddle"))

    response = _contribute(client, auth_headers, inventory_id, str(requirement.id), spare["id"])

    assert response.status_code == 200, response.data
    assert response.json["status"] == "covered"
    assert [c["item"]["id"] for c in response.json["contributions"]] == [spare["id"]]


def test_an_item_of_another_type_cannot_cover_it(client, auth_headers, trip_w_o_itinerary):
    inventory_id = trip_w_o_itinerary["inventory"]["id"]
    requirement = _requirement_named(trip_w_o_itinerary, "Spare paddle (split)")
    tow_line = _create_item(client, auth_headers, "My tow line", _type_id(client, "tow_line"))

    response = _contribute(client, auth_headers, inventory_id, str(requirement.id), tow_line["id"])

    assert response.status_code == 400
    assert "paddle" in response.json["message"].lower()
    assert _db.session.query(RequirementContribution).filter_by(requirement_id=requirement.id).count() == 0
    _session_still_usable()


def test_an_untyped_item_cannot_cover_a_typed_requirement(client, auth_headers, trip_w_o_itinerary):
    inventory_id = trip_w_o_itinerary["inventory"]["id"]
    requirement = _requirement_named(trip_w_o_itinerary, "Spare paddle (split)")
    untyped = _create_item(client, auth_headers, "Something long")

    response = _contribute(client, auth_headers, inventory_id, str(requirement.id), untyped["id"])

    assert response.status_code == 400
    assert _db.session.query(RequirementContribution).filter_by(requirement_id=requirement.id).count() == 0


def test_personal_gear_never_covers_a_group_requirement(client, auth_headers, trip_w_o_itinerary):
    """Even an untyped requirement, added by hand before M44, will not take a personal item."""
    inventory_id = trip_w_o_itinerary["inventory"]["id"]
    untyped_requirement = _add_requirement(client, auth_headers, inventory_id, "Something warm").json
    deck = _create_item(client, auth_headers, "My spray deck", _type_id(client, "spray_deck"))

    response = _contribute(client, auth_headers, inventory_id, untyped_requirement["id"], deck["id"])

    assert response.status_code == 400
    assert "personal" in response.json["message"].lower()
    assert (
        _db.session.query(RequirementContribution)
        .filter_by(requirement_id=UUID(untyped_requirement["id"]))
        .count()
        == 0
    )


def test_one_item_covers_one_requirement_per_trip(client, auth_headers, trip_w_o_itinerary):
    inventory_id = trip_w_o_itinerary["inventory"]["id"]
    tow_line_type = _type_id(client, "tow_line")
    first = _requirement_named(trip_w_o_itinerary, "Group tow line")
    second = _add_requirement(client, auth_headers, inventory_id, "Second tow line", tow_line_type).json
    tow_line = _create_item(client, auth_headers, "My tow line", tow_line_type)
    assert _contribute(client, auth_headers, inventory_id, str(first.id), tow_line["id"]).status_code == 200

    response = _contribute(client, auth_headers, inventory_id, second["id"], tow_line["id"])

    assert response.status_code == 400
    assert "Group tow line" in response.json["message"]
    assert _db.session.query(RequirementContribution).filter_by(item_id=UUID(tow_line["id"])).count() == 1


def test_an_untyped_item_still_covers_an_untyped_requirement(client, auth_headers, trip_w_o_itinerary):
    """Requirements and items added before M44 keep working with each other."""
    inventory_id = trip_w_o_itinerary["inventory"]["id"]
    requirement = _add_requirement(client, auth_headers, inventory_id, "Bag of spare bits").json
    item = _create_item(client, auth_headers, "Spare bits")

    response = _contribute(client, auth_headers, inventory_id, requirement["id"], item["id"])

    assert response.status_code == 200, response.data


def test_the_offline_path_applies_the_same_rules(client, trip_with_crew):
    trip = trip_with_crew["trip"]
    headers = trip_with_crew["leader_headers"]
    requirement = _requirement_named(trip, "Spare paddle (split)")
    tow_line = _create_item(client, headers, "Queued tow line", _type_id(client, "tow_line"))
    envelope = {
        "mutationId": str(uuid_extension.uuid7()),
        "entityType": "contribution",
        "operation": "create",
        "entityId": str(requirement.id),
        "payload": {"tripId": trip["id"], "itemId": tow_line["id"]},
        "deviceTimestamp": (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat(),
    }

    response = client.post(f"{MOBILE_SYNC_ENDPOINT}/mutations", headers=headers, json={"mutations": [envelope]})

    assert response.status_code == 200, response.data
    assert response.json["results"][0]["status"] == "rejected"
    assert _db.session.query(RequirementContribution).filter_by(requirement_id=requirement.id).count() == 0


# ---------------------------------------------------------------------------
# Catalog templates
# ---------------------------------------------------------------------------

def test_a_catalog_reset_to_default_carries_the_types_into_the_next_trip(client, auth_headers_2):
    reset = client.post(f"{CATALOG_ITEM_ENDPOINT}/reset-to-default", headers=auth_headers_2)
    assert reset.status_code in (200, 201), reset.data
    try:
        template = {row["name"]: row for row in client.get(f"{CATALOG_ITEM_ENDPOINT}/all", headers=auth_headers_2).json}
        assert template["Spare paddle (split)"]["gearType"]["slug"] == "paddle"
        assert template["Permits / licences"]["gearType"] is None

        created = client.post(f"{TRIP_ENDPOINT}/create", json={"inventory": {}}, headers=auth_headers_2)
        assert created.status_code == 201
        trip = json.loads(created.data)
        try:
            assert _requirement_named(trip, "Spare paddle (split)").gear_type.slug == "paddle"
        finally:
            client.delete(f"{TRIP_ENDPOINT}/{trip['id']}", headers=auth_headers_2)
    finally:
        for row in client.get(f"{CATALOG_ITEM_ENDPOINT}/all", headers=auth_headers_2).json:
            client.delete(f"{CATALOG_ITEM_ENDPOINT}/{row['id']}", headers=auth_headers_2)


@pytest.fixture
def template_owner(client, auth_headers_2):
    """A second paddler whose catalog template is emptied afterwards: a non-empty template
    would seed every trip that paddler creates in a later test."""
    yield auth_headers_2
    for row in client.get(f"{CATALOG_ITEM_ENDPOINT}/all", headers=auth_headers_2).json:
        client.delete(f"{CATALOG_ITEM_ENDPOINT}/{row['id']}", headers=auth_headers_2)


def _create_template(client, headers, payload):
    return client.post(f"{CATALOG_ITEM_ENDPOINT}/create", headers=headers, json=payload)


def test_a_template_takes_a_shareable_type_and_files_under_its_category(client, template_owner, category_ids):
    response = _create_template(
        client,
        template_owner,
        {"name": "Spare tow line", "gearTypeId": _type_id(client, "tow_line"), "categoryId": category_ids["first_aid"]},
    )

    assert response.status_code == 201, response.data
    stored = _db.session.get(CatalogItem, UUID(response.json["id"]))
    assert stored.gear_type.slug == "tow_line"
    # The type's category wins over the one the client sent.
    assert stored.category.slug == "gear"


def test_a_template_refuses_a_personal_type(client, template_owner):
    response = _create_template(
        client, template_owner, {"name": "Everyone's spray deck", "gearTypeId": _type_id(client, "spray_deck")}
    )

    assert response.status_code == 400
    assert _db.session.query(CatalogItem).filter_by(name="Everyone's spray deck").count() == 0
    _session_still_usable()


def test_retyping_a_template_moves_it_to_the_new_type_s_category(client, template_owner):
    template = _create_template(
        client, template_owner, {"name": "Group kit", "gearTypeId": _type_id(client, "tow_line")}
    ).json

    response = client.patch(
        f"{CATALOG_ITEM_ENDPOINT}/{template['id']}",
        headers=template_owner,
        json={"gearTypeId": _type_id(client, "first_aid_kit")},
    )

    assert response.status_code == 200, response.data
    stored = _db.session.get(CatalogItem, UUID(template["id"]))
    _db.session.refresh(stored)
    assert stored.gear_type.slug == "first_aid_kit"
    assert stored.category.slug == "first_aid"


def test_retyping_a_template_to_personal_gear_is_refused_and_the_template_left_alone(client, template_owner):
    template = _create_template(
        client, template_owner, {"name": "Group paddle", "gearTypeId": _type_id(client, "paddle")}
    ).json

    response = client.patch(
        f"{CATALOG_ITEM_ENDPOINT}/{template['id']}",
        headers=template_owner,
        json={"gearTypeId": _type_id(client, "spray_deck")},
    )

    assert response.status_code == 400
    stored = _db.session.get(CatalogItem, UUID(template["id"]))
    _db.session.refresh(stored)
    assert stored.gear_type.slug == "paddle"
    _session_still_usable()


def test_clearing_a_template_s_type_keeps_its_category(client, template_owner):
    template = _create_template(
        client, template_owner, {"name": "Something shared", "gearTypeId": _type_id(client, "paddle")}
    ).json

    response = client.patch(
        f"{CATALOG_ITEM_ENDPOINT}/{template['id']}", headers=template_owner, json={"gearTypeId": None}
    )

    assert response.status_code == 200, response.data
    assert response.json["gearType"] is None
    stored = _db.session.get(CatalogItem, UUID(template["id"]))
    _db.session.refresh(stored)
    assert stored.gear_type_id is None
    assert stored.category.slug == "gear"


# ---------------------------------------------------------------------------
# The migration's backfill
# ---------------------------------------------------------------------------

def test_the_backfill_types_rows_named_as_the_defaults_and_nothing_else(client, auth_headers, trip_w_o_itinerary):
    migration = _load_migration()
    requirement = _requirement_named(trip_w_o_itinerary, "Group tow line")
    named_paddle = _create_item(client, auth_headers, "paddle")
    custom = _create_item(client, auth_headers, "Werner Cyprus 210")
    already_typed = _create_item(client, auth_headers, "Head torch + batteries", _type_id(client, "first_aid_kit"))
    # As rows stood before the migration: no types at all.
    requirement.gear_type_id = None
    _db.session.get(Item, UUID(named_paddle["id"])).gear_type_id = None
    _db.session.commit()

    migration.backfill_gear_types(_db.session.connection())
    _db.session.commit()
    _db.session.expire_all()

    assert _db.session.get(TripRequirement, requirement.id).gear_type.slug == "tow_line"
    assert _db.session.get(Item, UUID(named_paddle["id"])).gear_type.slug == "paddle"
    assert _db.session.get(Item, UUID(custom["id"])).gear_type is None
    # A type someone already chose is never overwritten.
    assert _db.session.get(Item, UUID(already_typed["id"])).gear_type.slug == "first_aid_kit"


# ---------------------------------------------------------------------------
# Typing a requirement that has no type
# ---------------------------------------------------------------------------

def _set_type(client, headers, inventory_id, requirement_id, payload):
    return client.patch(
        f"{INVENTORY_ENDPOINT}/{inventory_id}/requirements/{requirement_id}", headers=headers, json=payload
    )


def _untyped_requirement(client, headers, inventory_id, name="Spare spray skirt line"):
    response = _add_requirement(client, headers, inventory_id, name)
    assert response.status_code == 201, response.data
    return response.json["id"]


def test_any_crew_member_types_an_untyped_requirement(client, auth_headers, trip_with_user2_as_crew):
    inventory_id = trip_with_user2_as_crew["trip"]["inventory"]["id"]
    crew = trip_with_user2_as_crew["crew_headers"]
    requirement_id = _untyped_requirement(client, auth_headers, inventory_id)

    response = _set_type(client, crew, inventory_id, requirement_id, {"gearTypeId": _type_id(client, "tow_line")})

    assert response.status_code == 200, response.data
    assert response.json["gearType"]["slug"] == "tow_line"
    assert response.json["category"] == "gear"
    assert _db.session.get(TripRequirement, UUID(requirement_id)).gear_type.slug == "tow_line"


def test_a_typed_requirement_keeps_its_type(client, auth_headers, trip_w_o_itinerary):
    inventory_id = trip_w_o_itinerary["inventory"]["id"]
    requirement = _requirement_named(trip_w_o_itinerary, "Spare paddle (split)")

    response = _set_type(client, auth_headers, inventory_id, str(requirement.id), {"gearTypeId": _type_id(client, "tow_line")})

    assert response.status_code == 400
    assert _db.session.get(TripRequirement, requirement.id).gear_type.slug == "paddle"
    _session_still_usable()


@pytest.mark.parametrize(
    "slug, payload",
    [
        pytest.param("spray_deck", None, id="personal gear"),
        pytest.param(None, {}, id="no type given"),
        pytest.param(None, {"gearTypeId": "not-a-type"}, id="unknown type"),
    ],
)
def test_refuses_a_type_that_cannot_be_a_group_need(client, auth_headers, trip_w_o_itinerary, slug, payload):
    inventory_id = trip_w_o_itinerary["inventory"]["id"]
    requirement_id = _untyped_requirement(client, auth_headers, inventory_id)
    body = payload if slug is None else {"gearTypeId": _type_id(client, slug)}

    response = _set_type(client, auth_headers, inventory_id, requirement_id, body)

    assert response.status_code == 400
    assert _db.session.get(TripRequirement, UUID(requirement_id)).gear_type is None
    _session_still_usable()


def test_someone_outside_the_trip_cannot_type_its_requirements(client, auth_headers, auth_headers_2, trip_w_o_itinerary):
    inventory_id = trip_w_o_itinerary["inventory"]["id"]
    requirement_id = _untyped_requirement(client, auth_headers, inventory_id)

    response = _set_type(client, auth_headers_2, inventory_id, requirement_id, {"gearTypeId": _type_id(client, "tow_line")})

    assert response.status_code == 403
    assert _db.session.get(TripRequirement, UUID(requirement_id)).gear_type is None
