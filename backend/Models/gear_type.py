import enum
from typing import Optional
from uuid import UUID as _UUID

from sqlalchemy import UUID, Enum, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from Models.base_model import BaseModel
from Models.item_category import ItemCategory


class GearNatureType(enum.Enum):
    """Whether gear of a type can ever be lent to the group.

    Personal gear (a spray deck) stays on its owner's own kit. Shareable gear (a tow line, a
    paddle) can cover a group requirement of its type.
    """
    PERSONAL = "personal"
    SHAREABLE = "shareable"


class GearType(BaseModel):
    """What a piece of gear is, so a group requirement is covered only by gear of its kind.

    Seeded from `DEFAULT_GEAR_TYPES` and extended by users; `slug` is derived from the name,
    so two people typing the same name get the same type.
    """

    __tablename__ = "gear_types"

    slug: Mapped[str] = mapped_column(String(100), nullable=False, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    category_id: Mapped[Optional[_UUID]] = mapped_column(
        UUID, ForeignKey("item_categories.id"), nullable=True, index=True
    )
    category: Mapped[Optional[ItemCategory]] = relationship(ItemCategory, lazy="joined")
    nature: Mapped[GearNatureType] = mapped_column(
        Enum(
            GearNatureType,
            name="gear_nature_type",
            values_callable=lambda obj: [e.value for e in obj],
        ),
        nullable=False,
    )
    # NULL for the seeded types.
    created_by_user_id: Mapped[Optional[_UUID]] = mapped_column(
        UUID, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
