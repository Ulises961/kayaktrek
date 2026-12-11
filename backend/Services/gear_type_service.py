"""GearType Service — the kinds of gear that match a group requirement to what covers it (M44)."""
import logging
import re
import unicodedata
from typing import Optional
from uuid import UUID

from flask import g
from sqlalchemy import func

from Api.database import db
from Models.gear_type import GearNatureType, GearType

logger = logging.getLogger(__name__)


def gear_type_slug(name: str) -> str:
    """The slug a name is filed under: "Throw bag" and "throw-bag" are the same type."""
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "_", ascii_name.lower()).strip("_")


class GearTypeService:
    """Reads and creates gear types."""

    @staticmethod
    def get_all() -> list[GearType]:
        """Every type, alphabetical by name."""
        return db.session.query(GearType).order_by(GearType.name).all()

    @staticmethod
    def ids_by_slug() -> dict[str, UUID]:
        """Slug → id, for seeding rows from the default lists."""
        return {slug: gear_type_id for slug, gear_type_id in db.session.query(GearType.slug, GearType.id).all()}

    @staticmethod
    def get_referenced(gear_type_id: object) -> GearType:
        """The type a request body names. An id that names no type is bad input (400), not a
        missing resource: the resource the request is about is the item or the requirement."""
        try:
            gear_type: Optional[GearType] = db.session.get(GearType, UUID(str(gear_type_id)))
        except ValueError:
            gear_type = None
        if gear_type is None:
            raise ValueError("Unknown gear type")
        return gear_type

    @staticmethod
    def get_for_requirement(gear_type_id: object) -> GearType:
        """The type a group requirement (or the template one is seeded from) names. It must be
        shareable: a personal need is met by each paddler's own kit, never by the group."""
        gear_type = GearTypeService.get_referenced(gear_type_id)
        if gear_type.nature != GearNatureType.SHAREABLE:
            raise ValueError(
                f"{gear_type.name} is personal gear: each paddler brings their own on their kit, "
                "so it cannot be a group requirement"
            )
        return gear_type

    @staticmethod
    def find_or_create(fields: dict) -> tuple[GearType, bool]:
        """The type the name already names, or a new one with the given nature.

        A name matches an existing type when it has the same slug ("Throw-bag") or the same
        name in another case ("pfd (Buoyancy Aid)"), so two people typing one thing get one
        type, and an existing type keeps the nature it was created with.

        Returns the type and whether it was created.
        """
        name: str = fields["name"]
        slug = gear_type_slug(name)
        if not slug:
            raise ValueError("A gear type's name needs a letter or a digit")

        existing: Optional[GearType] = (
            db.session.query(GearType)
            .filter((GearType.slug == slug) | (func.lower(GearType.name) == name.lower()))
            .first()
        )
        if existing is not None:
            return existing, False

        gear_type = GearType(
            slug=slug,
            name=name,
            nature=GearNatureType(fields["nature"]),
            category_id=fields.get("category_id"),
            created_by_user_id=UUID(str(g.current_user_id)),
        )
        db.session.add(gear_type)
        db.session.commit()
        db.session.refresh(gear_type)
        logger.info("gear_type_created", extra={"gear_type_id": str(gear_type.id), "slug": slug})
        return gear_type, True
