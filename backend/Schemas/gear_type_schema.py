import re

from marshmallow import ValidationError, fields, pre_load, validates

from Models.gear_type import GearNatureType
from Schemas.base_schema import BaseSchema
from Schemas.item_category_schema import ItemCategorySchema


class GearTypeSchema(BaseSchema):
    """A gear type as clients see it, and the fields a paddler sends to create one.

    Loading returns a plain dict: `GearTypeService.find_or_create` decides whether the name
    already names a type, so the schema never builds the model itself.
    """

    slug = fields.String(dump_only=True)
    name = fields.String(required=True)
    nature = fields.Enum(GearNatureType, by_value=True, required=True)
    # write-only: accepted from the client, returned as the nested category
    category_id = fields.UUID(load_only=True, allow_none=True, load_default=None)
    category = fields.Nested(ItemCategorySchema, dump_only=True)

    @pre_load
    def collapse_whitespace(self, data, **kwargs):
        if isinstance(data.get("name"), str):
            data["name"] = " ".join(data["name"].split())
        return data

    @validates("name")
    def validate_name(self, value, **kwargs):
        if not value:
            raise ValidationError("A gear type needs a name")
        if len(value) > 100:
            raise ValidationError("A gear type's name cannot exceed 100 characters")
        if re.search(r'[<>"\';]', value):
            raise ValidationError("A gear type's name contains invalid characters")
        if not re.search(r"[0-9A-Za-zÀ-ÿ]", value):
            raise ValidationError("A gear type's name needs a letter or a digit")
