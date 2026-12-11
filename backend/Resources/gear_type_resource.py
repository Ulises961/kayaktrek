from http import HTTPStatus
import logging
from flask import Blueprint, jsonify, request
from flask.typing import ResponseReturnValue

from Schemas.gear_type_schema import GearTypeSchema
from Services.gear_type_service import GearTypeService
from Services.Middleware.auth_middleware import JWTService

logger = logging.getLogger(__name__)

GEAR_TYPE_ENDPOINT = "/api/v1/gear-types"
gear_type_api = Blueprint("gear_type", __name__, url_prefix=GEAR_TYPE_ENDPOINT)


@gear_type_api.route("", methods=["GET"])
def get_gear_types() -> ResponseReturnValue:
    """GET /api/gear-types — every gear type (public, no auth required).
    ---
    get:
      summary: List gear types
      description: >
        Reference data, public like item categories. A type's nature says whether gear of
        that kind can cover a group requirement (shareable) or stays on its owner's own kit
        (personal).
      responses:
        200:
          description: All gear types, alphabetical by name
          content:
            application/json:
              schema:
                type: array
                items: GearTypeSchema
    """
    gear_types = GearTypeService.get_all()
    return jsonify(GearTypeSchema(many=True).dump(gear_types)), HTTPStatus.OK


@gear_type_api.route("/create", methods=["POST"])
@JWTService.authenticate_restful
def create_gear_type() -> ResponseReturnValue:
    """POST /api/gear-types/create — create a gear type, or find the one the name already names.
    ---
    post:
      summary: Create a gear type
      description: >
        A name that matches an existing type (same slug, or the same name in another case)
        returns that type unchanged, with its own nature, rather than creating a second one.
      requestBody:
        content:
          application/json:
            schema: GearTypeSchema
      responses:
        201:
          description: The created type
          content:
            application/json:
              schema: GearTypeSchema
        200:
          description: The existing type the name already names
          content:
            application/json:
              schema: GearTypeSchema
        422:
          description: The name or the nature is missing or invalid
    """
    fields = GearTypeSchema().load(request.get_json() or {})
    gear_type, created = GearTypeService.find_or_create(fields)
    status = HTTPStatus.CREATED if created else HTTPStatus.OK
    return jsonify(GearTypeSchema().dump(gear_type)), status
