"""Keeping a trip's dates and its itinerary's day dates from contradicting each other.

Pure model-level helpers: they change objects already loaded in the session and never commit,
so the caller's transaction decides when the change lands (same contract as `bump_route_version`).
"""
import logging
from datetime import date
from typing import Optional, Tuple

from marshmallow import ValidationError

from Models.trip import Trip
from Services.Utils.point_ordering import bump_route_version

logger = logging.getLogger(__name__)


def _itinerary_span(trip: Trip) -> Optional[Tuple[date, date]]:
    """The earliest and latest day date of a trip's itinerary, once its first and last paddling
    days are both dated. Until then the itinerary has not said when it starts and ends, so it has
    nothing to give the trip: a day dated in the middle of an itinerary being filled in is not
    the trip's start."""
    itinerary = trip.itinerary
    if itinerary is None:
        return None
    paddling_days = sorted((day for day in itinerary.days if day.day_number >= 1), key=lambda day: day.day_number)
    if not paddling_days or paddling_days[0].date is None or paddling_days[-1].date is None:
        return None
    dates = [day.date for day in paddling_days if day.date is not None]
    return min(dates), max(dates)


def fill_missing_trip_dates(trip: Trip) -> None:
    """Give a trip the start and end it lacks from its itinerary's dates. A date the trip already
    has is never touched: moving it is the leader's own decision, made on the trip."""
    span = _itinerary_span(trip)
    if span is None:
        return
    first, last = span
    if trip.date_from is None and (trip.date_to is None or first <= trip.date_to):
        trip.date_from = first
    if trip.date_to is None and (trip.date_from is None or last >= trip.date_from):
        trip.date_to = last


def is_outside_trip(trip: Trip, day_date: date) -> bool:
    """True when a trip that has the bound says the date falls before its start or after its end."""
    return (trip.date_from is not None and day_date < trip.date_from) or (
        trip.date_to is not None and day_date > trip.date_to
    )


def require_within_trip(trip: Trip, day_date: date) -> None:
    """Refuse a day date the trip's own dates exclude. The trip is extended first, by whoever
    wants a later or earlier day, never as a side effect of dating one."""
    if is_outside_trip(trip, day_date):
        raise ValidationError(
            f"{day_date.isoformat()} is outside the trip's dates; change the trip's dates first.",
            field_name="date",
        )


def clear_day_dates_left_outside(trip: Trip) -> int:
    """After the trip was given new dates: if any dated day now falls outside them, the days were
    dated for a trip that is no longer this one, so every day's date is cleared (not just the ones
    outside) and the itinerary has to be dated again against the new dates. Returns how many days
    were cleared. The route version moves on, so a phone still holding the old dates reconciles
    against this instead of pushing them back."""
    itinerary = trip.itinerary
    if itinerary is None:
        return 0
    dated_days = [day for day in itinerary.days if day.date is not None]
    if not any(is_outside_trip(trip, day.date) for day in dated_days if day.date is not None):
        return 0
    for day in dated_days:
        day.date = None
    bump_route_version(itinerary)
    logger.info(
        "trip_dates_cleared_day_dates",
        extra={"trip_id": str(trip.id), "itinerary_id": str(itinerary.id), "days_cleared": len(dated_days)},
    )
    return len(dated_days)
