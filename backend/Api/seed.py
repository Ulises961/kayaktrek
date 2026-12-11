"""
Seed helpers — idempotent inserts run once at app startup.
"""
from typing import Optional, TypedDict

from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert as pg_insert

from Api.database import db
from Models.gear_type import GearNatureType, GearType
from Models.item_category import ItemCategory
from Models.item import Item, ItemStatusType
from Models.personal_packing_item import PersonalPackingItem
from Models.place_category import PlaceCategory
from Models.trip_member import TripMember

DEFAULT_CATEGORIES = [
    {"slug": "gear",       "name": "Gear"},
    {"slug": "clothing",   "name": "Clothing"},
    {"slug": "first_aid",  "name": "First Aid"},
    {"slug": "camping",    "name": "Camping"},
    {"slug": "repair",     "name": "Repair"},
    {"slug": "travel",     "name": "Travel"},
    {"slug": "generic",    "name": "Generic"},
    {"slug": "food",       "name": "Food"},
]

# Gear types (M44): what a piece of gear is, so a group requirement is covered only by gear of
# its kind. `nature` is whether that kind can ever be lent to the group: shareable gear covers
# requirements, personal gear stays on its owner's own kit. Categories reference
# DEFAULT_CATEGORIES slugs above. Users add their own types; these are the starting set.
DEFAULT_GEAR_TYPES = [
    # Shareable
    {"slug": "tow_line",          "name": "Tow line",                    "category": "gear",      "nature": "shareable"},
    {"slug": "emergency_shelter", "name": "Emergency shelter",           "category": "gear",      "nature": "shareable"},
    {"slug": "vhf_radio",         "name": "VHF radio",                   "category": "gear",      "nature": "shareable"},
    {"slug": "plb",               "name": "PLB / EPIRB",                 "category": "gear",      "nature": "shareable"},
    {"slug": "flares",            "name": "Flares / signalling",         "category": "gear",      "nature": "shareable"},
    {"slug": "chart",             "name": "Chart + waterproof case",     "category": "gear",      "nature": "shareable"},
    {"slug": "paddle",            "name": "Paddle",                      "category": "gear",      "nature": "shareable"},
    {"slug": "head_torch",        "name": "Head torch",                  "category": "gear",      "nature": "shareable"},
    {"slug": "dry_bag",           "name": "Dry bag",                     "category": "gear",      "nature": "shareable"},
    {"slug": "bilge_pump",        "name": "Bilge pump",                  "category": "gear",      "nature": "shareable"},
    {"slug": "paddle_float",      "name": "Paddle float",                "category": "gear",      "nature": "shareable"},
    {"slug": "compass",           "name": "Compass",                     "category": "gear",      "nature": "shareable"},
    {"slug": "first_aid_kit",     "name": "First aid kit",               "category": "first_aid", "nature": "shareable"},
    {"slug": "sun_cream",         "name": "Sun cream",                   "category": "first_aid", "nature": "shareable"},
    {"slug": "repair_kit",        "name": "Repair kit",                  "category": "repair",    "nature": "shareable"},
    {"slug": "tent",              "name": "Tent / tarp",                 "category": "camping",   "nature": "shareable"},
    {"slug": "stove",             "name": "Stove + fuel",                "category": "camping",   "nature": "shareable"},
    {"slug": "cook_pot",          "name": "Cook pot / mess kit",         "category": "camping",   "nature": "shareable"},
    {"slug": "water_filter",      "name": "Water filter / purification", "category": "camping",   "nature": "shareable"},
    {"slug": "trowel",            "name": "Trowel",                      "category": "camping",   "nature": "shareable"},
    {"slug": "sleeping_bag",      "name": "Sleeping bag",                "category": "camping",   "nature": "shareable"},
    {"slug": "hat",               "name": "Hat",                         "category": "clothing",  "nature": "shareable"},
    {"slug": "water",             "name": "Water",                       "category": "food",      "nature": "shareable"},
    {"slug": "water_container",   "name": "Water bottle / bladder",      "category": "food",      "nature": "shareable"},
    {"slug": "food",              "name": "Food",                        "category": "food",      "nature": "shareable"},
    # Personal
    {"slug": "pfd",               "name": "PFD (buoyancy aid)",          "category": "gear",      "nature": "personal"},
    {"slug": "spray_deck",        "name": "Spray deck",                  "category": "gear",      "nature": "personal"},
    {"slug": "helmet",            "name": "Helmet",                      "category": "gear",      "nature": "personal"},
    {"slug": "whistle",           "name": "Whistle",                     "category": "gear",      "nature": "personal"},
    {"slug": "rescue_knife",      "name": "Rescue knife",                "category": "gear",      "nature": "personal"},
    {"slug": "sponge",            "name": "Sponge",                      "category": "gear",      "nature": "personal"},
    {"slug": "drysuit",           "name": "Drysuit / wetsuit",           "category": "clothing",  "nature": "personal"},
    {"slug": "paddle_jacket",     "name": "Paddle jacket (cag)",         "category": "clothing",  "nature": "personal"},
    {"slug": "gloves",            "name": "Pogies / gloves",             "category": "clothing",  "nature": "personal"},
    {"slug": "boots",             "name": "Wetsuit boots",               "category": "clothing",  "nature": "personal"},
    {"slug": "base_layer",        "name": "Thermal base layer",          "category": "clothing",  "nature": "personal"},
    {"slug": "mid_layer",         "name": "Fleece / mid layer",          "category": "clothing",  "nature": "personal"},
    {"slug": "insulated_jacket",  "name": "Insulated jacket",            "category": "clothing",  "nature": "personal"},
    {"slug": "waterproof_shell",  "name": "Waterproof shell",            "category": "clothing",  "nature": "personal"},
    {"slug": "neck_gaiter",       "name": "Buff / neck gaiter",          "category": "clothing",  "nature": "personal"},
    {"slug": "socks",             "name": "Socks",                       "category": "clothing",  "nature": "personal"},
    {"slug": "underwear",         "name": "Underwear",                   "category": "clothing",  "nature": "personal"},
    {"slug": "camp_shoes",        "name": "Camp shoes",                  "category": "clothing",  "nature": "personal"},
    {"slug": "trousers",          "name": "Trousers",                    "category": "clothing",  "nature": "personal"},
    {"slug": "dry_change",        "name": "Full dry change",             "category": "clothing",  "nature": "personal"},
    {"slug": "medication",        "name": "Personal medication",         "category": "first_aid", "nature": "personal"},
    {"slug": "lip_balm",          "name": "Lip balm",                    "category": "first_aid", "nature": "personal"},
    {"slug": "sleeping_mat",      "name": "Sleeping mat",                "category": "camping",   "nature": "personal"},
    {"slug": "mug",               "name": "Mug + utensils",              "category": "camping",   "nature": "personal"},
    {"slug": "documents",         "name": "ID / documents",              "category": "travel",    "nature": "personal"},
    {"slug": "car_keys",          "name": "Car keys",                    "category": "travel",    "nature": "personal"},
    {"slug": "cash",              "name": "Cash / card",                 "category": "travel",    "nature": "personal"},
    {"slug": "phone",             "name": "Phone + power bank",          "category": "generic",   "nature": "personal"},
    {"slug": "sunglasses",        "name": "Sunglasses",                  "category": "generic",   "nature": "personal"},
]


class RequirementSpec(TypedDict):
    name: str
    category: str
    gear_type: Optional[str]


class KitItemSpec(TypedDict):
    name: str
    category: str
    gear_type: str


# Default SHARED trip requirements — the group's collective kit, seeded leader-owned
# into every new trip's inventory at creation so the gear checklist never starts
# empty. One member brings each. The private per-paddler kit is DEFAULT_PERSONAL_KIT,
# seeded per member. Categories reference DEFAULT_CATEGORIES slugs above; gear types
# reference DEFAULT_GEAR_TYPES, and a permit, being a document rather than gear, has none.
DEFAULT_TRIP_REQUIREMENTS: list[RequirementSpec] = [
    {"name": "Spare paddle (split)",        "category": "gear",      "gear_type": "paddle"},
    {"name": "Group tow line",              "category": "gear",      "gear_type": "tow_line"},
    {"name": "Chart + waterproof case",     "category": "gear",      "gear_type": "chart"},
    {"name": "VHF radio",                   "category": "gear",      "gear_type": "vhf_radio"},
    {"name": "PLB / EPIRB",                 "category": "gear",      "gear_type": "plb"},
    {"name": "Flares / signalling mirror",  "category": "gear",      "gear_type": "flares"},
    {"name": "Group emergency shelter",     "category": "gear",      "gear_type": "emergency_shelter"},
    {"name": "Group first aid kit",         "category": "first_aid", "gear_type": "first_aid_kit"},
    {"name": "Repair kit",                  "category": "repair",    "gear_type": "repair_kit"},
    {"name": "Tent / tarp",                 "category": "camping",   "gear_type": "tent"},
    {"name": "Stove + fuel",                "category": "camping",   "gear_type": "stove"},
    {"name": "Cook pot / mess kit",         "category": "camping",   "gear_type": "cook_pot"},
    {"name": "Group extra water",           "category": "camping",   "gear_type": "water"},
    {"name": "Group food",                  "category": "camping",   "gear_type": "food"},
    {"name": "Water filter / purification", "category": "camping",   "gear_type": "water_filter"},
    {"name": "Trowel",                      "category": "camping",   "gear_type": "trowel"},
    {"name": "Permits / licences",          "category": "travel",    "gear_type": None},
]


# Default PRIVATE personal kit — each paddler's own gear, seeded onto their
# private packing list when they join a trip (leader at trip creation, crew on
# invitation-accept). The shared group set lives in DEFAULT_TRIP_REQUIREMENTS. An item
# here of a shareable type (the paddle) can still cover a group requirement; the client
# asks first, since it is the one the paddler packed for themselves. Categories
# reference DEFAULT_CATEGORIES slugs above; gear types reference DEFAULT_GEAR_TYPES.
DEFAULT_PERSONAL_KIT: list[KitItemSpec] = [
    {"name": "PFD (buoyancy aid)",      "category": "gear",      "gear_type": "pfd"},
    {"name": "Paddle",                  "category": "gear",      "gear_type": "paddle"},
    {"name": "Spray deck",              "category": "gear",      "gear_type": "spray_deck"},
    {"name": "Helmet",                  "category": "gear",      "gear_type": "helmet"},
    {"name": "Bilge pump",              "category": "gear",      "gear_type": "bilge_pump"},
    {"name": "Paddle float",            "category": "gear",      "gear_type": "paddle_float"},
    {"name": "Deck compass",            "category": "gear",      "gear_type": "compass"},
    {"name": "Whistle",                 "category": "gear",      "gear_type": "whistle"},
    {"name": "Rescue knife",            "category": "gear",      "gear_type": "rescue_knife"},
    {"name": "Head torch + batteries",  "category": "gear",      "gear_type": "head_torch"},
    {"name": "Dry bags",                "category": "gear",      "gear_type": "dry_bag"},
    {"name": "Sponge",                  "category": "gear",      "gear_type": "sponge"},
    {"name": "Drysuit / wetsuit",       "category": "clothing",  "gear_type": "drysuit"},
    {"name": "Paddle jacket (cag)",     "category": "clothing",  "gear_type": "paddle_jacket"},
    {"name": "Pogies / gloves",         "category": "clothing",  "gear_type": "gloves"},
    {"name": "Wetsuit boots",           "category": "clothing",  "gear_type": "boots"},
    {"name": "Thermal base layers",     "category": "clothing",  "gear_type": "base_layer"},
    {"name": "Fleece / mid layer",      "category": "clothing",  "gear_type": "mid_layer"},
    {"name": "Insulated jacket",        "category": "clothing",  "gear_type": "insulated_jacket"},
    {"name": "Waterproof shell",        "category": "clothing",  "gear_type": "waterproof_shell"},
    {"name": "Warm hat",                "category": "clothing",  "gear_type": "hat"},
    {"name": "Sun hat",                 "category": "clothing",  "gear_type": "hat"},
    {"name": "Buff / neck gaiter",      "category": "clothing",  "gear_type": "neck_gaiter"},
    {"name": "Spare wool socks",        "category": "clothing",  "gear_type": "socks"},
    {"name": "Spare underwear",         "category": "clothing",  "gear_type": "underwear"},
    {"name": "Camp shoes",              "category": "clothing",  "gear_type": "camp_shoes"},
    {"name": "Quick-dry trousers",      "category": "clothing",  "gear_type": "trousers"},
    {"name": "Full dry change",         "category": "clothing",  "gear_type": "dry_change"},
    {"name": "Personal medication",     "category": "first_aid", "gear_type": "medication"},
    {"name": "Sun cream",               "category": "first_aid", "gear_type": "sun_cream"},
    {"name": "Lip balm",                "category": "first_aid", "gear_type": "lip_balm"},
    {"name": "Sleeping bag",            "category": "camping",   "gear_type": "sleeping_bag"},
    {"name": "Sleeping mat",            "category": "camping",   "gear_type": "sleeping_mat"},
    {"name": "Mug + utensils",          "category": "camping",   "gear_type": "mug"},
    {"name": "Drinking water",          "category": "food",      "gear_type": "water"},
    {"name": "Water bottles / bladder", "category": "food",      "gear_type": "water_container"},
    {"name": "Daily meals",             "category": "food",      "gear_type": "food"},
    {"name": "Snacks",                  "category": "food",      "gear_type": "food"},
    {"name": "ID / documents",          "category": "travel",    "gear_type": "documents"},
    {"name": "Car keys",                "category": "travel",    "gear_type": "car_keys"},
    {"name": "Cash / card",             "category": "travel",    "gear_type": "cash"},
    {"name": "Phone + power bank",      "category": "generic",   "gear_type": "phone"},
    {"name": "Sunglasses",              "category": "generic",   "gear_type": "sunglasses"},
]

# Map-place categories (the kinds a paddler can drop). `icon` is a kebab-case Lucide
# glyph name; admins can extend this catalogue at runtime via POST /api/place-categories,
# but a new icon only renders distinctly once it's added to the frontend place-icons map.
DEFAULT_PLACE_CATEGORIES = [
    # Water & sustenance
    {"slug": "freshwater",   "name": "Freshwater",    "icon": "droplet"},
    {"slug": "food",         "name": "Food",          "icon": "utensils"},
    {"slug": "shop",         "name": "Shop",          "icon": "store"},
    {"slug": "kayak_rental", "name": "Kayak rental",  "icon": "kayak"},
    {"slug": "fuel",         "name": "Fuel",          "icon": "fuel"},
    {"slug": "pub",          "name": "Pub",           "icon": "beer"},
    # Sleep & shelter
    {"slug": "campsite",     "name": "Campsite",      "icon": "tent"},
    {"slug": "shelter",      "name": "Shelter",       "icon": "house"},
    {"slug": "accommodation", "name": "Accommodation", "icon": "bed"},
    # Launch & land transport
    {"slug": "slipway",      "name": "Slipway",       "icon": "anchor"},
    {"slug": "parking",      "name": "Parking",       "icon": "square-parking"},
    {"slug": "harbour",      "name": "Harbour",       "icon": "sailboat"},
    {"slug": "bus",          "name": "Bus stop",      "icon": "bus"},
    {"slug": "train",        "name": "Train station", "icon": "train-front"},
    # On-water transport
    {"slug": "ferry",        "name": "Ferry",         "icon": "ship"},
    # Hazards
    {"slug": "hazard",       "name": "Hazard",        "icon": "triangle-alert"},
    # Safety & comms
    {"slug": "lifeboat",     "name": "Lifeboat / coastguard", "icon": "life-buoy"},
    {"slug": "first_aid",    "name": "First aid",     "icon": "cross"},
    {"slug": "phone_signal", "name": "Phone signal",  "icon": "signal"},
    # Nature & scenery
    {"slug": "viewpoint",    "name": "Viewpoint",     "icon": "eye"},
    {"slug": "beach",        "name": "Beach",         "icon": "umbrella"},
    {"slug": "wildlife",     "name": "Wildlife",      "icon": "bird"},
    # Facilities
    {"slug": "toilet",       "name": "Toilet",        "icon": "toilet"},
    # Catch-all
    {"slug": "other",        "name": "Other",         "icon": "map-pin"},
]


def seed_item_categories() -> None:
    """Insert the default item categories if they don't already exist.

    Uses an atomic ON CONFLICT DO NOTHING upsert so that concurrent startups
    (backend, worker and migrate containers all call createApp at once) never
    race on the check-then-insert and crash on a UniqueViolation.
    """
    stmt = (
        pg_insert(ItemCategory)
        .values(DEFAULT_CATEGORIES)
        .on_conflict_do_nothing(index_elements=["slug"])
    )
    db.session.execute(stmt)
    db.session.commit()


def seed_gear_types() -> None:
    """Insert the default gear types if they don't already exist.

    Runs after seed_item_categories, whose slugs it resolves. Atomic upsert, concurrency-safe
    across simultaneous container startups (see seed_item_categories). A type a deployment
    already holds keeps its name and nature; only a missing category is filled in, which is
    what a type inserted by the M44 migration before its category was seeded lacks.
    """
    category_ids = {category.slug: category.id for category in db.session.query(ItemCategory).all()}
    rows = [
        {
            "slug": spec["slug"],
            "name": spec["name"],
            "category_id": category_ids.get(spec["category"]),
            "nature": GearNatureType(spec["nature"]),
        }
        for spec in DEFAULT_GEAR_TYPES
    ]
    stmt = pg_insert(GearType).values(rows)
    stmt = stmt.on_conflict_do_update(
        index_elements=["slug"],
        set_={"category_id": func.coalesce(GearType.category_id, stmt.excluded.category_id)},
    )
    db.session.execute(stmt)
    db.session.commit()


def seed_member_packing(member: TripMember) -> None:
    """Seed a trip member's private packing list from the default personal kit.

    Called wherever a TripMember is minted — the leader at trip creation, crew on
    invitation-accept — so both paths converge here. Lazy find-or-create: each
    DEFAULT_PERSONAL_KIT entry is matched in the member's gear closet by name and
    created (suggested, default_pack=True) if absent, then linked as a
    PersonalPackingItem. Idempotent: existing closet items are reused (Item is
    per-user, so later trips never duplicate gear) and packing entries already on
    this member's list are skipped. The caller owns the commit.

    Custom items the user has flagged default_pack=True are seeded too — that flag,
    not membership in the catalog, is what marks gear as "always pack on trips".
    """
    user_id = member.user_id
    category_ids = {c.slug: c.id for c in db.session.query(ItemCategory).all()}
    gear_type_ids = {gear_type.slug: gear_type.id for gear_type in db.session.query(GearType).all()}
    closet = {
        item.name: item
        for item in db.session.query(Item).filter_by(user_id=user_id).all()
    }

    # 1. Ensure every default-kit item exists in the member's gear closet.
    for spec in DEFAULT_PERSONAL_KIT:
        if spec["name"] not in closet:
            item = Item(
                name=spec["name"],
                category_id=category_ids.get(spec["category"]),
                gear_type_id=gear_type_ids.get(spec["gear_type"]),
                user_id=user_id,
                status=ItemStatusType.SUGGESTED,
                default_pack=True,
            )
            db.session.add(item)
            closet[spec["name"]] = item
    db.session.flush()  # assign ids to any newly-created items

    # 2. Link a packing entry for every default-pack closet item not already listed.
    already_listed = {
        p.item_id
        for p in db.session.query(PersonalPackingItem)
        .filter_by(trip_member_id=member.id)
        .all()
    }
    for item in closet.values():
        if item.default_pack and item.id not in already_listed:
            db.session.add(
                PersonalPackingItem(
                    trip_member_id=member.id,
                    item_id=item.id,
                    checked=False,
                )
            )
            already_listed.add(item.id)
            
def seed_place_categories() -> None:
    """Insert the default map-place categories if they don't already exist.

    Atomic ON CONFLICT DO NOTHING upsert — concurrency-safe across simultaneous
    container startups (see seed_item_categories).
    """
    stmt = (
        pg_insert(PlaceCategory)
        .values(DEFAULT_PLACE_CATEGORIES)
        .on_conflict_do_nothing(index_elements=["slug"])
    )
    db.session.execute(stmt)
    db.session.commit()
