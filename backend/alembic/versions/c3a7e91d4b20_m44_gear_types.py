"""M44: gear types, so a group requirement is covered only by gear of its kind

Adds `gear_types` and a nullable `gear_type_id` on `item`, `trip_requirement` and
`catalog_item`; inserts the default types; and types every row named exactly as one of the
default requirements or default kit items, in any case. A row with any other name stays
untyped, and a row already typed is never touched.

Expand-only: a new table and nullable columns. The lists below are frozen copies of
`Api/seed.py` as of this migration, so a later edit to the seed cannot change what this does.

Revision ID: c3a7e91d4b20
Revises: a5e5f13c9447
Create Date: 2026-12-09 12:00:00.000000

"""
from datetime import datetime, timezone

import sqlalchemy as sa
import uuid_extension
from alembic import op
from sqlalchemy.engine import Connection


# revision identifiers, used by Alembic.
revision = "c3a7e91d4b20"
down_revision = "a5e5f13c9447"
branch_labels = None
depends_on = None


# slug, name, category slug, nature
_GEAR_TYPES = [
    ("tow_line", "Tow line", "gear", "shareable"),
    ("emergency_shelter", "Emergency shelter", "gear", "shareable"),
    ("vhf_radio", "VHF radio", "gear", "shareable"),
    ("plb", "PLB / EPIRB", "gear", "shareable"),
    ("flares", "Flares / signalling", "gear", "shareable"),
    ("chart", "Chart + waterproof case", "gear", "shareable"),
    ("paddle", "Paddle", "gear", "shareable"),
    ("head_torch", "Head torch", "gear", "shareable"),
    ("dry_bag", "Dry bag", "gear", "shareable"),
    ("bilge_pump", "Bilge pump", "gear", "shareable"),
    ("paddle_float", "Paddle float", "gear", "shareable"),
    ("compass", "Compass", "gear", "shareable"),
    ("first_aid_kit", "First aid kit", "first_aid", "shareable"),
    ("sun_cream", "Sun cream", "first_aid", "shareable"),
    ("repair_kit", "Repair kit", "repair", "shareable"),
    ("tent", "Tent / tarp", "camping", "shareable"),
    ("stove", "Stove + fuel", "camping", "shareable"),
    ("cook_pot", "Cook pot / mess kit", "camping", "shareable"),
    ("water_filter", "Water filter / purification", "camping", "shareable"),
    ("trowel", "Trowel", "camping", "shareable"),
    ("sleeping_bag", "Sleeping bag", "camping", "shareable"),
    ("hat", "Hat", "clothing", "shareable"),
    ("water", "Water", "food", "shareable"),
    ("water_container", "Water bottle / bladder", "food", "shareable"),
    ("food", "Food", "food", "shareable"),
    ("pfd", "PFD (buoyancy aid)", "gear", "personal"),
    ("spray_deck", "Spray deck", "gear", "personal"),
    ("helmet", "Helmet", "gear", "personal"),
    ("whistle", "Whistle", "gear", "personal"),
    ("rescue_knife", "Rescue knife", "gear", "personal"),
    ("sponge", "Sponge", "gear", "personal"),
    ("drysuit", "Drysuit / wetsuit", "clothing", "personal"),
    ("paddle_jacket", "Paddle jacket (cag)", "clothing", "personal"),
    ("gloves", "Pogies / gloves", "clothing", "personal"),
    ("boots", "Wetsuit boots", "clothing", "personal"),
    ("base_layer", "Thermal base layer", "clothing", "personal"),
    ("mid_layer", "Fleece / mid layer", "clothing", "personal"),
    ("insulated_jacket", "Insulated jacket", "clothing", "personal"),
    ("waterproof_shell", "Waterproof shell", "clothing", "personal"),
    ("neck_gaiter", "Buff / neck gaiter", "clothing", "personal"),
    ("socks", "Socks", "clothing", "personal"),
    ("underwear", "Underwear", "clothing", "personal"),
    ("camp_shoes", "Camp shoes", "clothing", "personal"),
    ("trousers", "Trousers", "clothing", "personal"),
    ("dry_change", "Full dry change", "clothing", "personal"),
    ("medication", "Personal medication", "first_aid", "personal"),
    ("lip_balm", "Lip balm", "first_aid", "personal"),
    ("sleeping_mat", "Sleeping mat", "camping", "personal"),
    ("mug", "Mug + utensils", "camping", "personal"),
    ("documents", "ID / documents", "travel", "personal"),
    ("car_keys", "Car keys", "travel", "personal"),
    ("cash", "Cash / card", "travel", "personal"),
    ("phone", "Phone + power bank", "generic", "personal"),
    ("sunglasses", "Sunglasses", "generic", "personal"),
]

# The default requirements' and default kit's names, and the type each one is.
_TYPE_OF_DEFAULT_NAME = {
    "Spare paddle (split)": "paddle",
    "Group tow line": "tow_line",
    "Chart + waterproof case": "chart",
    "VHF radio": "vhf_radio",
    "PLB / EPIRB": "plb",
    "Flares / signalling mirror": "flares",
    "Group emergency shelter": "emergency_shelter",
    "Group first aid kit": "first_aid_kit",
    "Repair kit": "repair_kit",
    "Tent / tarp": "tent",
    "Stove + fuel": "stove",
    "Cook pot / mess kit": "cook_pot",
    "Group extra water": "water",
    "Group food": "food",
    "Water filter / purification": "water_filter",
    "Trowel": "trowel",
    "PFD (buoyancy aid)": "pfd",
    "Paddle": "paddle",
    "Spray deck": "spray_deck",
    "Helmet": "helmet",
    "Bilge pump": "bilge_pump",
    "Paddle float": "paddle_float",
    "Deck compass": "compass",
    "Whistle": "whistle",
    "Rescue knife": "rescue_knife",
    "Head torch + batteries": "head_torch",
    "Dry bags": "dry_bag",
    "Sponge": "sponge",
    "Drysuit / wetsuit": "drysuit",
    "Paddle jacket (cag)": "paddle_jacket",
    "Pogies / gloves": "gloves",
    "Wetsuit boots": "boots",
    "Thermal base layers": "base_layer",
    "Fleece / mid layer": "mid_layer",
    "Insulated jacket": "insulated_jacket",
    "Waterproof shell": "waterproof_shell",
    "Warm hat": "hat",
    "Sun hat": "hat",
    "Buff / neck gaiter": "neck_gaiter",
    "Spare wool socks": "socks",
    "Spare underwear": "underwear",
    "Camp shoes": "camp_shoes",
    "Quick-dry trousers": "trousers",
    "Full dry change": "dry_change",
    "Personal medication": "medication",
    "Sun cream": "sun_cream",
    "Lip balm": "lip_balm",
    "Sleeping bag": "sleeping_bag",
    "Sleeping mat": "sleeping_mat",
    "Mug + utensils": "mug",
    "Drinking water": "water",
    "Water bottles / bladder": "water_container",
    "Daily meals": "food",
    "Snacks": "food",
    "ID / documents": "documents",
    "Car keys": "car_keys",
    "Cash / card": "cash",
    "Phone + power bank": "phone",
    "Sunglasses": "sunglasses",
}

_TYPED_TABLES = ("item", "trip_requirement", "catalog_item")


def insert_default_gear_types(connection: Connection) -> None:
    """The default types, each under its category when that category exists."""
    now = datetime.now(timezone.utc)
    for slug, name, category_slug, nature in _GEAR_TYPES:
        connection.execute(
            sa.text(
                "INSERT INTO gear_types (id, slug, name, category_id, nature, created, updated) "
                "VALUES (:id, :slug, :name, "
                "(SELECT id FROM item_categories WHERE slug = :category_slug), "
                "CAST(:nature AS gear_nature_type), :now, :now) "
                "ON CONFLICT (slug) DO NOTHING"
            ),
            {
                "id": uuid_extension.uuid7(),
                "slug": slug,
                "name": name,
                "category_slug": category_slug,
                "nature": nature,
                "now": now,
            },
        )


def backfill_gear_types(connection: Connection) -> None:
    """Type every untyped row whose name is a default's, in any case."""
    for table in _TYPED_TABLES:
        for name, slug in _TYPE_OF_DEFAULT_NAME.items():
            connection.execute(
                sa.text(
                    f"UPDATE {table} SET gear_type_id = gear_types.id "  # noqa: S608 - table from a fixed tuple
                    "FROM gear_types "
                    f"WHERE gear_types.slug = :slug AND lower({table}.name) = lower(:name) "
                    f"AND {table}.gear_type_id IS NULL"
                ),
                {"slug": slug, "name": name},
            )


def upgrade() -> None:
    op.create_table(
        "gear_types",
        sa.Column("slug", sa.String(length=100), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("category_id", sa.UUID(), nullable=True),
        sa.Column("nature", sa.Enum("personal", "shareable", name="gear_nature_type"), nullable=False),
        sa.Column("created_by_user_id", sa.UUID(), nullable=True),
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("created", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["category_id"], ["item_categories.id"]),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_gear_types_slug"), "gear_types", ["slug"], unique=True)
    op.create_index(op.f("ix_gear_types_category_id"), "gear_types", ["category_id"], unique=False)

    for table in _TYPED_TABLES:
        op.add_column(table, sa.Column("gear_type_id", sa.UUID(), nullable=True))
        op.create_index(op.f(f"ix_{table}_gear_type_id"), table, ["gear_type_id"], unique=False)
        op.create_foreign_key(f"fk_{table}_gear_type_id", table, "gear_types", ["gear_type_id"], ["id"])

    connection = op.get_bind()
    insert_default_gear_types(connection)
    backfill_gear_types(connection)


def downgrade() -> None:
    for table in _TYPED_TABLES:
        op.drop_constraint(f"fk_{table}_gear_type_id", table, type_="foreignkey")
        op.drop_index(op.f(f"ix_{table}_gear_type_id"), table_name=table)
        op.drop_column(table, "gear_type_id")
    op.drop_index(op.f("ix_gear_types_category_id"), table_name="gear_types")
    op.drop_index(op.f("ix_gear_types_slug"), table_name="gear_types")
    op.drop_table("gear_types")
    sa.Enum(name="gear_nature_type").drop(op.get_bind(), checkfirst=True)
