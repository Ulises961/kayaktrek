"""A trip's dates and its itinerary's day dates must not contradict each other.

Two rules, enforced where the dates are written:
  * a trip with no dates takes them from the itinerary once its first and last paddling days
    are both dated (never overwriting a date the trip already has), and
  * re-dating the trip so that it leaves out a dated day clears the dates of every day, since
    the days were dated for a trip that is no longer that trip.
Day dates are never "un-propagated": undating or moving days leaves the trip's dates alone.
"""
from datetime import date, timedelta
from uuid import UUID

from Api.database import db
from Models.trip import Trip
from Resources.day_resource import DAY_ENDPOINT
from Resources.itinerary_resource import ITINERARY_ENDPOINT
from Resources.mobile_sync_resource import MOBILE_SYNC_ENDPOINT
from Resources.point_resource import POINT_ENDPOINT
from Resources.trip_resource import TRIP_ENDPOINT
from Services.Utils.trip_dates import fill_missing_trip_dates


def _iso(offset_days: int) -> str:
    """A day `offset_days` from a fixed point a month ahead, relative so the test never rots."""
    return (date.today() + timedelta(days=30 + offset_days)).isoformat()


def _trip_with_undated_days(client, headers, count=3, trip_fields=None):
    trip = client.post(
        f"{TRIP_ENDPOINT}/create", json={"inventory": {}, **(trip_fields or {})}, headers=headers
    )
    assert trip.status_code == 201
    created = client.post(
        f"{ITINERARY_ENDPOINT}/create",
        json={
            "tripId": trip.json["id"],
            "days": [{"dayNumber": number, "date": None, "points": []} for number in range(1, count + 1)],
        },
        headers=headers,
    )
    assert created.status_code == 201
    return trip.json["id"], created.json["id"]


def _numbered_days(client, headers, itinerary_id):
    itinerary = client.get(f"{ITINERARY_ENDPOINT}/{itinerary_id}", headers=headers).json
    return sorted((day for day in itinerary["days"] if day["dayNumber"] >= 1), key=lambda day: day["dayNumber"])


def _trip_dates(client, headers, trip_id):
    trip = client.get(f"{TRIP_ENDPOINT}/{trip_id}", headers=headers).json
    return trip["dateFrom"], trip["dateTo"]


def _date_day(client, headers, day_id, day_date):
    return client.patch(f"{DAY_ENDPOINT}/{day_id}", headers=headers, json={"date": day_date})


def _date_trip(client, headers, trip_id, **fields):
    return client.patch(f"{TRIP_ENDPOINT}/{trip_id}", headers=headers, json=fields)


# ── an itinerary's dates reach a trip that has none ─────────────────────────

def test_dating_the_first_and_last_day_gives_the_trip_those_dates(client, auth_headers):
    trip_id, itinerary_id = _trip_with_undated_days(client, auth_headers)
    days = _numbered_days(client, auth_headers, itinerary_id)

    assert _date_day(client, auth_headers, days[0]["id"], _iso(0)).status_code == 200
    assert _trip_dates(client, auth_headers, trip_id) == (None, None)

    assert _date_day(client, auth_headers, days[2]["id"], _iso(4)).status_code == 200
    assert _trip_dates(client, auth_headers, trip_id) == (_iso(0), _iso(4))


def test_a_middle_day_alone_does_not_give_the_trip_dates(client, auth_headers):
    trip_id, itinerary_id = _trip_with_undated_days(client, auth_headers)
    days = _numbered_days(client, auth_headers, itinerary_id)

    assert _date_day(client, auth_headers, days[1]["id"], _iso(2)).status_code == 200

    assert _trip_dates(client, auth_headers, trip_id) == (None, None)


def test_a_one_day_itinerary_gives_the_trip_that_day(client, auth_headers):
    trip_id, itinerary_id = _trip_with_undated_days(client, auth_headers, count=1)
    day = _numbered_days(client, auth_headers, itinerary_id)[0]

    assert _date_day(client, auth_headers, day["id"], _iso(0)).status_code == 200

    assert _trip_dates(client, auth_headers, trip_id) == (_iso(0), _iso(0))


def test_a_date_the_trip_already_has_is_kept_and_only_the_missing_one_is_filled(client, auth_headers):
    trip_id, itinerary_id = _trip_with_undated_days(client, auth_headers, trip_fields={"dateFrom": _iso(-1)})
    days = _numbered_days(client, auth_headers, itinerary_id)

    assert _date_day(client, auth_headers, days[0]["id"], _iso(0)).status_code == 200
    assert _date_day(client, auth_headers, days[2]["id"], _iso(4)).status_code == 200

    assert _trip_dates(client, auth_headers, trip_id) == (_iso(-1), _iso(4))


def test_a_trip_with_both_dates_is_left_alone_by_day_dates_inside_them(client, auth_headers):
    trip_id, itinerary_id = _trip_with_undated_days(
        client, auth_headers, trip_fields={"dateFrom": _iso(0), "dateTo": _iso(9)}
    )
    days = _numbered_days(client, auth_headers, itinerary_id)

    assert _date_day(client, auth_headers, days[0]["id"], _iso(1)).status_code == 200
    assert _date_day(client, auth_headers, days[2]["id"], _iso(5)).status_code == 200

    assert _trip_dates(client, auth_headers, trip_id) == (_iso(0), _iso(9))


def test_creating_a_day_completes_the_itinerary_and_gives_the_trip_its_dates(client, auth_headers):
    trip = client.post(f"{TRIP_ENDPOINT}/create", json={"inventory": {}}, headers=auth_headers).json
    itinerary = client.post(
        f"{ITINERARY_ENDPOINT}/create", json={"tripId": trip["id"]}, headers=auth_headers
    ).json

    created = client.post(
        f"{DAY_ENDPOINT}/create",
        headers=auth_headers,
        json={"itineraryId": itinerary["id"], "dayNumber": 1, "date": _iso(2)},
    )

    assert created.status_code == 201
    assert _trip_dates(client, auth_headers, trip["id"]) == (_iso(2), _iso(2))


def test_the_builders_day_boundaries_give_the_trip_its_dates(client, auth_headers):
    trip_id, itinerary_id = _trip_with_undated_days(client, auth_headers, count=2)
    days = _numbered_days(client, auth_headers, itinerary_id)
    day0_id = next(
        day["id"]
        for day in client.get(f"{ITINERARY_ENDPOINT}/{itinerary_id}", headers=auth_headers).json["days"]
        if day["dayNumber"] == 0
    )
    first = client.post(f"{POINT_ENDPOINT}/create", headers=auth_headers, json={"dayId": day0_id, "type": "stop"}).json
    second = client.post(f"{POINT_ENDPOINT}/create", headers=auth_headers, json={"dayId": day0_id, "type": "stop"}).json

    resp = client.post(
        f"{ITINERARY_ENDPOINT}/{itinerary_id}/apply-boundaries",
        headers=auth_headers,
        json={
            "boundaries": [
                {"dayId": days[0]["id"], "startPointId": first["id"], "endPointId": first["id"], "date": _iso(0)},
                {"dayId": days[1]["id"], "startPointId": second["id"], "endPointId": second["id"], "date": _iso(3)},
            ],
            "points": [],
        },
    )

    assert resp.status_code == 200
    assert _trip_dates(client, auth_headers, trip_id) == (_iso(0), _iso(3))


def test_a_route_pushed_from_a_phone_gives_the_trip_its_dates(client, auth_headers):
    trip_id, itinerary_id = _trip_with_undated_days(client, auth_headers, count=2)
    pulled = client.get(f"{MOBILE_SYNC_ENDPOINT}/trip/{trip_id}/route/pull", headers=auth_headers).json
    dates = {day["dayNumber"]: day_date for day, day_date in zip(
        sorted((d for d in pulled["days"] if d["dayNumber"] >= 1), key=lambda d: d["dayNumber"]),
        (_iso(0), _iso(2)),
    )}
    days = [{**day, "date": dates.get(day["dayNumber"], day.get("date"))} for day in pulled["days"]]

    resp = client.post(
        f"{MOBILE_SYNC_ENDPOINT}/trip/{trip_id}/route/push",
        headers=auth_headers,
        json={"baseRouteVersion": pulled["routeVersion"], "days": days, "points": pulled["points"]},
    )

    assert resp.status_code == 200
    assert _trip_dates(client, auth_headers, trip_id) == (_iso(0), _iso(2))


def test_a_trip_with_no_itinerary_has_nothing_to_give_its_dates():
    trip = Trip()

    fill_missing_trip_dates(trip)

    assert (trip.date_from, trip.date_to) == (None, None)


def test_moving_a_days_boundary_points_still_moves_the_route_version(client, auth_headers):
    # Dating a day shares PATCH /day with moving its boundary points; the date handling must not
    # have swallowed the route-version bump that a boundary change owes a phone's next push.
    _, itinerary_id = _trip_with_undated_days(client, auth_headers, count=1)
    itinerary = client.get(f"{ITINERARY_ENDPOINT}/{itinerary_id}", headers=auth_headers).json
    day0_id = next(day["id"] for day in itinerary["days"] if day["dayNumber"] == 0)
    point = client.post(f"{POINT_ENDPOINT}/create", headers=auth_headers, json={"dayId": day0_id, "type": "stop"}).json
    day = _numbered_days(client, auth_headers, itinerary_id)[0]
    before = client.get(f"{ITINERARY_ENDPOINT}/{itinerary_id}", headers=auth_headers).json["routeVersion"]

    resp = client.patch(f"{DAY_ENDPOINT}/{day['id']}", headers=auth_headers, json={"startPointId": point["id"]})

    assert resp.status_code == 200
    assert client.get(f"{ITINERARY_ENDPOINT}/{itinerary_id}", headers=auth_headers).json["routeVersion"] > before


# ── a day cannot be dated outside the trip it belongs to ────────────────────

def test_a_day_cannot_be_dated_outside_the_trips_dates(client, auth_headers):
    trip_id, itinerary_id = _trip_with_undated_days(
        client, auth_headers, trip_fields={"dateFrom": _iso(0), "dateTo": _iso(5)}
    )
    day = _numbered_days(client, auth_headers, itinerary_id)[0]

    for outside in (_iso(-1), _iso(6)):
        resp = _date_day(client, auth_headers, day["id"], outside)
        assert resp.status_code == 400
        assert "trip" in str(resp.json).lower()

    assert _numbered_days(client, auth_headers, itinerary_id)[0]["date"] is None
    assert _trip_dates(client, auth_headers, trip_id) == (_iso(0), _iso(5))


def test_a_day_may_take_the_first_and_last_day_of_the_trip(client, auth_headers):
    _, itinerary_id = _trip_with_undated_days(
        client, auth_headers, trip_fields={"dateFrom": _iso(0), "dateTo": _iso(5)}
    )
    days = _numbered_days(client, auth_headers, itinerary_id)

    assert _date_day(client, auth_headers, days[0]["id"], _iso(0)).status_code == 200
    assert _date_day(client, auth_headers, days[2]["id"], _iso(5)).status_code == 200


def test_a_day_that_was_already_outside_can_keep_its_date(client, auth_headers):
    # Data that predates the rule: the day carries a date the trip does not cover. Saving the
    # same date again (as the builder does for every day) must not be refused.
    trip_id, itinerary_id = _trip_with_undated_days(client, auth_headers)
    day = _numbered_days(client, auth_headers, itinerary_id)[0]
    assert _date_day(client, auth_headers, day["id"], _iso(0)).status_code == 200
    # Build the contradiction the way old data had it: the trip's dates written straight to the
    # row, over a day that is already dated (the API would now clear that day instead).
    trip = db.session.get(Trip, UUID(trip_id))
    trip.date_from = date.fromisoformat(_iso(3))
    trip.date_to = date.fromisoformat(_iso(8))
    db.session.commit()

    resp = _date_day(client, auth_headers, day["id"], _iso(0))

    assert resp.status_code == 200


# ── re-dating the trip over its itinerary ───────────────────────────────────

def _dated_trip(client, headers, first=0, last=4):
    trip_id, itinerary_id = _trip_with_undated_days(client, headers)
    days = _numbered_days(client, headers, itinerary_id)
    assert _date_day(client, headers, days[0]["id"], _iso(first)).status_code == 200
    assert _date_day(client, headers, days[1]["id"], _iso((first + last) // 2)).status_code == 200
    assert _date_day(client, headers, days[2]["id"], _iso(last)).status_code == 200
    assert _trip_dates(client, headers, trip_id) == (_iso(first), _iso(last))
    return trip_id, itinerary_id


def _days_dates(client, headers, itinerary_id):
    return [day["date"] for day in _numbered_days(client, headers, itinerary_id)]


def test_moving_the_trip_clear_of_its_days_clears_the_days_dates(client, auth_headers):
    trip_id, itinerary_id = _dated_trip(client, auth_headers)

    resp = _date_trip(client, auth_headers, trip_id, dateFrom=_iso(10), dateTo=_iso(14))

    assert resp.status_code == 200
    assert _trip_dates(client, auth_headers, trip_id) == (_iso(10), _iso(14))
    assert _days_dates(client, auth_headers, itinerary_id) == [None, None, None]


def test_the_scenario_that_found_it_a_trip_starting_mid_itinerary_and_ending_before_it(client, auth_headers):
    trip_id, itinerary_id = _dated_trip(client, auth_headers, first=0, last=8)

    resp = _date_trip(client, auth_headers, trip_id, dateFrom=_iso(4), dateTo=_iso(6))

    assert resp.status_code == 200
    assert _days_dates(client, auth_headers, itinerary_id) == [None, None, None]


def test_a_range_that_still_holds_every_day_leaves_their_dates(client, auth_headers):
    trip_id, itinerary_id = _dated_trip(client, auth_headers)

    resp = _date_trip(client, auth_headers, trip_id, dateFrom=_iso(-3), dateTo=_iso(9))

    assert resp.status_code == 200
    assert _days_dates(client, auth_headers, itinerary_id) == [_iso(0), _iso(2), _iso(4)]


def test_ending_the_trip_before_its_last_day_clears_them_all_not_just_that_one(client, auth_headers):
    trip_id, itinerary_id = _dated_trip(client, auth_headers)

    resp = _date_trip(client, auth_headers, trip_id, dateTo=_iso(3))

    assert resp.status_code == 200
    assert _days_dates(client, auth_headers, itinerary_id) == [None, None, None]


def test_a_change_to_the_trip_that_is_not_its_dates_leaves_the_days_alone(client, auth_headers):
    trip_id, itinerary_id = _dated_trip(client, auth_headers)

    resp = _date_trip(client, auth_headers, trip_id, destination="Shetland")

    assert resp.status_code == 200
    assert _days_dates(client, auth_headers, itinerary_id) == [_iso(0), _iso(2), _iso(4)]


def test_clearing_the_days_makes_a_phone_with_the_old_dates_reconcile_instead_of_restoring_them(client, auth_headers):
    trip_id, itinerary_id = _dated_trip(client, auth_headers)
    before = client.get(f"{ITINERARY_ENDPOINT}/{itinerary_id}", headers=auth_headers).json["routeVersion"]

    _date_trip(client, auth_headers, trip_id, dateFrom=_iso(10), dateTo=_iso(14))

    after = client.get(f"{ITINERARY_ENDPOINT}/{itinerary_id}", headers=auth_headers).json["routeVersion"]
    assert after > before


def test_re_dating_a_trip_with_no_dated_days_is_unchanged(client, auth_headers):
    trip_id, itinerary_id = _trip_with_undated_days(client, auth_headers)
    before = client.get(f"{ITINERARY_ENDPOINT}/{itinerary_id}", headers=auth_headers).json["routeVersion"]

    resp = _date_trip(client, auth_headers, trip_id, dateFrom=_iso(0), dateTo=_iso(4))

    assert resp.status_code == 200
    assert client.get(f"{ITINERARY_ENDPOINT}/{itinerary_id}", headers=auth_headers).json["routeVersion"] == before


def test_a_trip_with_no_itinerary_can_still_be_re_dated(client, auth_headers):
    trip = client.post(f"{TRIP_ENDPOINT}/create", json={"inventory": {}}, headers=auth_headers).json

    resp = _date_trip(client, auth_headers, trip["id"], dateFrom=_iso(0), dateTo=_iso(4))

    assert resp.status_code == 200
    assert _trip_dates(client, auth_headers, trip["id"]) == (_iso(0), _iso(4))


def test_undating_nothing_ever_takes_a_date_off_the_trip(client, auth_headers):
    # Clearing the days (by moving the trip) does not blank the dates the trip was just given.
    trip_id, itinerary_id = _dated_trip(client, auth_headers)

    _date_trip(client, auth_headers, trip_id, dateFrom=_iso(10), dateTo=_iso(14))

    assert _trip_dates(client, auth_headers, trip_id) == (_iso(10), _iso(14))
