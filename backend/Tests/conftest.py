import os
from datetime import date
from functools import lru_cache
import json
import pytest
from unittest.mock import patch
from sqlalchemy import create_engine, text
from sqlalchemy.exc import NoResultFound
from sqlalchemy.pool import NullPool as _NullPool

from Models.user import User
from Models.item_category import ItemCategory
from Models.trip_member import MemberRoleType
from Schemas.trip_member_schema import TripMemberSchema
from uuid import UUID
from Resources.inventory_resource import INVENTORY_ENDPOINT
from Resources.item_resource import ITEM_ENDPOINT
from Resources.itinerary_resource import ITINERARY_ENDPOINT
from Resources.trip_resource import TRIP_ENDPOINT
from Services.Middleware.auth_middleware import JWTService
from Services.crypto_service import generate_keypair
from Tests.auth_helpers import FakeDenylist, access_token_for
from Tests.isolated_client import PerRequestContextClient
from Api.app import createApp
from Api.database import db as _db
from Api.seed import seed_gear_types, seed_item_categories, seed_place_categories
from Models.place_category import PlaceCategory


def _get_worker_id(request) -> str:
    """Return the pytest-xdist worker ID, or 'master' for single-process runs."""
    if hasattr(request.config, 'workerinput'):
        return request.config.workerinput['workerid']
    return 'master'


#  Postgres's "IF NOT EXISTS" DDL is check-then-create, not atomic — concurrent xdist
#  workers racing CREATE EXTENSION / CREATE SCHEMA at session start can still throw
#  duplicate-object errors (or, worse, leave two workers silently sharing one schema).
#  Every worker takes this session-level advisory lock before bootstrapping so the
#  create-schema step is fully serialized; a stable arbitrary key shared by all workers.
_SCHEMA_BOOTSTRAP_LOCK_KEY = 4_882_193_001


@pytest.fixture(scope='session')
def app(request):
    """Session-wide test Flask application, isolated to its own PostgreSQL schema."""
    worker_id = _get_worker_id(request)
    # PID-suffixed so a respawned/zombie xdist worker can never collide with a live one
    # under the same worker id — each schema maps 1:1 to one real OS process.
    schema = f"test_{worker_id}_{os.getpid()}"

    # Bootstrap using a plain connection (no custom search_path) so that:
    #   - the PostGIS extension lands in public (accessible to all schemas via search_path)
    #   - the worker schema is created before the app engine (with search_path) is set up
    db_url = os.getenv("TESTING_DATABASE_URL", os.getenv("DATABASE_URL"))
    bootstrap = create_engine(db_url, poolclass=_NullPool)
    with bootstrap.connect() as conn:
        conn.execute(text("SELECT pg_advisory_lock(:key)"), {"key": _SCHEMA_BOOTSTRAP_LOCK_KEY})
        try:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS postgis SCHEMA public"))
            conn.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{schema}"'))
            conn.commit()
        finally:
            conn.execute(text("SELECT pg_advisory_unlock(:key)"), {"key": _SCHEMA_BOOTSTRAP_LOCK_KEY})
            conn.commit()
    bootstrap.dispose()

    app = createApp('testing', schema=schema)
    app.test_client_class = PerRequestContextClient
    ctx = app.app_context()
    ctx.push()
    # NOT _db.create_all() — Flask-SQLAlchemy's create_all() always checkfirst=True, and
    # Postgres's has_table() (what checkfirst uses) checks *every* schema on search_path, not
    # just the first. CI applies `alembic upgrade head` into "public" before the test step
    # runs, so "public" always already holds a real, structurally-complete copy of every
    # table; checkfirst=True finds those via "{schema},public" search_path and silently
    # no-ops table creation for this worker, leaving its ORM traffic to fall through
    # search_path onto that one shared "public" copy instead of its own isolated schema —
    # confirmed by reproducing the exact cross-worker duplicate-key/deadlock signature seen
    # in CI locally (pre-apply migrations to "public", then run pytest -n auto).
    # checkfirst=False skips that check and unconditionally issues CREATE TABLE, which
    # Postgres always resolves against the *first* schema on search_path (this worker's own).
    _db.metadata.create_all(bind=_db.engine, checkfirst=False)
    seed_item_categories()
    seed_gear_types()
    seed_place_categories()

    def teardown():
        _db.session.remove()
        # DROP SCHEMA ... CASCADE is the authoritative cleanup, so run it even if
        # drop_all() fails — otherwise a failed drop_all (e.g. stale tables left by
        # a different branch's models) strands the schema and corrupts the next run.
        try:
            _db.drop_all()
        finally:
            cleanup = create_engine(db_url, poolclass=_NullPool)
            with cleanup.connect() as conn:
                conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
                conn.commit()
            cleanup.dispose()
            _db.engine.dispose()
            ctx.pop()

    request.addfinalizer(teardown)
    return app


@lru_cache(maxsize=None)
def _keypair_fields(password: str) -> dict:
    """The medical-notes keypair a client generates and posts at registration (M22).

    Memoised per password because 600,000 PBKDF2 iterations is the point of the scheme,
    and function-scoped fixtures register a fresh user for a large share of the suite.
    Any keypair wrapped under the right password will do — these tests never care which.
    """
    public_key, ciphertext, nonce, salt = generate_keypair(password)
    return {
        "publicKey": public_key,
        "privateKeyCiphertext": ciphertext,
        "privateKeyNonce": nonce,
        "privateKeySalt": salt,
    }


def _registration(data: dict) -> dict:
    """Registration payload plus the client-side keypair, as the web client sends it."""
    return {**data, **_keypair_fields(data["pwd"])}


def _activate_user(mail: str) -> User:
    """Directly activate a test user in the DB (bypasses email flow)."""
    user = User.query.filter_by(mail=mail).first()
    if not user:
        raise NoResultFound(f"User {mail} not found after registration")
    user.active = True
    _db.session.commit()
    return user


@pytest.fixture(scope="session")
def user_1(app):
    client = app.test_client()
    user1 = {
        "mail": "test.user@gmail.com",
        "pwd": "testPassword6$",
        "phone": "+390123456789",
        "name": "Test User",
        "username": "test",
        "admin": True
    }
    response = client.post("/api/v1/auth/register", json=_registration(user1))
    assert response.status_code == 201
    return _activate_user("test.user@gmail.com")


@pytest.fixture(scope="session")
def user_2(app):
    client = app.test_client()
    user2 = {
        "mail": "test1.user@gmail.com",
        "pwd": "pwdTest2$",
        "phone": "+391234567899",
        "name": "Don",
        "surname": "charles",
        "username": "charles99"
    }
    response = client.post("/api/v1/auth/register", json=_registration(user2))
    assert response.status_code == 201
    return _activate_user("test1.user@gmail.com")

@pytest.fixture(scope="function")
def denylist(app):
    """Deterministic revocation denylist (M17) — see FakeDenylist for why it is not a
    real Redis. Request it in any test that asserts an access token dies *immediately*."""
    fake = FakeDenylist()
    with patch("Services.session_service.revocation_redis", return_value=fake):
        yield fake


class FakeTripChangeRedis:
    """The trip change log (M36), as far as the service uses it. Autouse below so no test
    depends on a reachable Redis just because a commit now publishes.

    `eval` stands in for the append script: it does what the script's comments say it does,
    and `Tests/94_m36_trip_change_log_redis_test.py` runs the real script against a real Redis
    (when one is reachable) so this stand-in cannot drift from it unnoticed."""

    def __init__(self):
        self.revisions: dict[str, int] = {}
        self.logs: dict[str, dict[str, int]] = {}
        self.ttls: dict[str, int] = {}

    def get(self, key):
        revision = self.revisions.get(key)
        return None if revision is None else str(revision)

    def eval(self, script, numkeys, *keys_and_args):
        revision_key, log_key = keys_and_args[:2]
        payload, max_entries, ttl_seconds = keys_and_args[numkeys], int(keys_and_args[numkeys + 1]), int(
            keys_and_args[numkeys + 2]
        )
        revision = self.revisions[revision_key] = self.revisions.get(revision_key, 0) + 1
        log = self.logs.setdefault(log_key, {})
        log[f"{revision}|{payload}"] = revision
        for member in sorted(log, key=log.__getitem__)[:-max_entries]:
            del log[member]
        self.ttls[log_key] = ttl_seconds
        return revision

    def zrangebyscore(self, key, minimum, maximum):
        assert maximum == "+inf"
        log = self.logs.get(key, {})
        return [member for member in sorted(log, key=log.__getitem__) if log[member] >= minimum]

    def expire_log(self, trip_id):
        """What the log's TTL does to a trip nobody has changed for an hour: the entries go,
        the revision counter stays."""
        self.logs.pop(f"trip:{trip_id}:log", None)

    def entries(self, trip_id) -> list[dict]:
        """Every logged commit for a trip, oldest first, as `{rev, changes}` — or `{rev,
        changes: None}` for one too large to list."""
        log = self.logs.get(f"trip:{trip_id}:log", {})
        entries = []
        for member in sorted(log, key=log.__getitem__):
            revision, _, payload = member.partition("|")
            entries.append({"rev": int(revision), "changes": None if payload == "!" else json.loads(payload)})
        return entries

    def reset(self):
        """Forget what was logged so far, keeping revisions: a test's setup writes are not
        what it asserts on."""
        self.logs.clear()


@pytest.fixture(autouse=True)
def trip_change_redis():
    fake = FakeTripChangeRedis()
    with patch("Services.trip_change_service.live_redis", return_value=fake):
        yield fake


class FakeMailFailureRedis:
    """The mail send-failure record (`Services/mail_service.py`), as far as it uses Redis: one
    sorted set. Autouse below, so a test that makes a send fail never writes into a developer's
    real Redis, and none depends on one being reachable (CI runs no Redis service)."""

    def __init__(self):
        self.sets: dict[str, dict[str, float]] = {}
        self.ttls: dict[str, int] = {}
        self.down = False

    def pipeline(self):
        return FakeMailFailurePipeline(self)

    def zcount(self, key, minimum, maximum):
        assert maximum == "+inf"
        if self.down:
            raise ConnectionError("redis down")
        return sum(1 for score in self.sets.get(key, {}).values() if score >= minimum)


class FakeMailFailurePipeline:
    def __init__(self, redis_fake):
        self.redis_fake = redis_fake
        self.operations = []

    def zadd(self, key, mapping):
        self.operations.append(lambda: self.redis_fake.sets.setdefault(key, {}).update(mapping))

    def zremrangebyscore(self, key, minimum, maximum):
        def trim():
            members = self.redis_fake.sets.setdefault(key, {})
            for member in [m for m, score in members.items() if minimum <= score <= maximum]:
                del members[member]
        self.operations.append(trim)

    def expire(self, key, seconds):
        self.operations.append(lambda: self.redis_fake.ttls.update({key: seconds}))

    def execute(self):
        if self.redis_fake.down:
            raise ConnectionError("redis down")
        for operation in self.operations:
            operation()


@pytest.fixture(autouse=True)
def mail_failure_redis():
    fake = FakeMailFailureRedis()
    with patch("Services.mail_service.monitoring_redis", return_value=fake):
        yield fake


@pytest.fixture(scope='session')
def client(app):
    """Test client for making requests."""
    return app.test_client()

@pytest.fixture(scope='session')
def id(user_1):
    """Create first test user and return their public_id."""
    return str(user_1.id)

@pytest.fixture(scope='session')
def id_2(user_2):
    """Create second test user and return their id."""

    return str(user_2.id)


@pytest.fixture(scope='session')
def auth_token(app, user_1):
    """Get JWT token for the test user."""

    return access_token_for(user_1)

@pytest.fixture(scope='session')
def auth_headers(auth_token):
    """Return authorization headers for authenticated requests."""
    return {'Authorization': f'Bearer {auth_token}'}

@pytest.fixture(scope='session')
def auth_token_2(app, user_2):
    """Get JWT token for the second test user."""
    return access_token_for(user_2)

@pytest.fixture(scope='session')
def auth_headers_2(auth_token_2):
    """Return authorization headers for the second test user."""
    return {'Authorization': f'Bearer {auth_token_2}'}

@pytest.fixture(scope='function')
def outsider_headers(app, client):
    """
    Register a fresh user, yield their auth headers, then delete them.
    Useful for tests that need a guaranteed non-member, independent of session state.
    """
    outsider_data = {
        "mail": "outsider.tmp@example.com",
        "pwd": "Outsider9$",
        "phone": "+39099900002",
        "name": "Outsider",
        "username": "outsider_tmp",
    }
    client.post("/api/v1/auth/register", json=_registration(outsider_data))
    with app.app_context():
        outsider = _activate_user("outsider.tmp@example.com")
        token = access_token_for(outsider)
        outsider_id = str(outsider.id)

    yield {"Authorization": f"Bearer {token}"}

    with app.app_context():
        user = _db.session.query(User).filter_by(id=UUID(outsider_id)).first()
        if user:
            _db.session.delete(user)
            _db.session.commit()

@pytest.fixture(scope="session")
def category_ids(app):
    """Return a slug→id mapping for all seeded item categories.

    The app fixture already pushed an application context, so we query directly
    without creating a nested context (which would open a separate session).
    """
    rows = _db.session.query(ItemCategory.slug, ItemCategory.id).all()
    return {slug: str(cat_id) for slug, cat_id in rows}


@pytest.fixture(scope="session")
def place_category_ids(app):
    """Return a slug→id mapping for all seeded place categories."""
    rows = _db.session.query(PlaceCategory.slug, PlaceCategory.id).all()
    return {slug: str(cat_id) for slug, cat_id in rows}


@pytest.fixture(scope="function")
def inventory_with_items(client, auth_headers, id, category_ids):
    """Create a personal inventory with two items for testing.

    Yields a dict:
        {
            "inventory": <inventory response dict>,
            "items": [<item1 response dict>, <item2 response dict>],
        }
    """
    inv_response = client.post(f"{INVENTORY_ENDPOINT}/create", headers=auth_headers, json={})
    assert inv_response.status_code == 201
    inv_data = json.loads(inv_response.data)
    inventory_id = inv_data['id']

    items = []
    for payload in [
        {"inventoryId": inventory_id, "categoryId": category_ids["travel"], "name": "compass"},
        {"inventoryId": inventory_id, "categoryId": category_ids["first_aid"], "name": "scissors"},
    ]:
        r = client.post(f"{ITEM_ENDPOINT}/create", headers=auth_headers, json=payload)
        assert r.status_code == 201
        items.append(json.loads(r.data))

    yield {"inventory": inv_data, "items": items}

    for item in items:
        try:
            client.delete(f"{ITEM_ENDPOINT}/{item['id']}", headers=auth_headers)
        except Exception:
            pass
    try:
        client.delete(f"{INVENTORY_ENDPOINT}/{inventory_id}", headers=auth_headers)
    except Exception:
        pass


@pytest.fixture(scope='function')
def empty_inventory(client, auth_headers, id):
    """Create an empty inventory for testing."""
    response = client.post(f"{INVENTORY_ENDPOINT}/create", headers=auth_headers, json={})
    assert response.status_code == 201
    inventory_data = json.loads(response.data)

    yield inventory_data

    try:
        client.delete(f"{INVENTORY_ENDPOINT}/{inventory_data['id']}", headers=auth_headers)
    except Exception:
        pass


@pytest.fixture(scope="function")
def trip_w_o_itinerary(client, auth_headers):
    """Create a trip without an itinerary."""
    response = client.post(f"{TRIP_ENDPOINT}/create", json={"inventory": {}}, headers=auth_headers)
    assert response.status_code == 201
    trip_data = json.loads(response.data)

    yield trip_data

    try:
        client.delete(f"{TRIP_ENDPOINT}/{trip_data['id']}", headers=auth_headers)
    except Exception:
        pass

@pytest.fixture(scope="function")
def itinerary(client, auth_headers, trip_w_o_itinerary):
    days = [
        {
            "dayNumber": 1,
            "date": date.fromisoformat('2020-12-31').strftime("%Y-%m-%d"),
            "points": [],
        },
        {
            "dayNumber": 2,
            "date": date.fromisoformat('2020-01-01').strftime("%Y-%m-%d"),
            "points": []
        }
    ]

    itinerary = {"days": days, "tripId": trip_w_o_itinerary["id"]}
    response = client.post(f"{ITINERARY_ENDPOINT}/create", json=itinerary, headers=auth_headers)
    assert response.status_code == 201

    itinerary_data = json.loads(response.data)

    yield itinerary_data

     # Cleanup: try to delete the itinerary
    try:
        client.delete(f"{ITINERARY_ENDPOINT}/{itinerary_data['id']}", headers=auth_headers)
    except:
        pass


@pytest.fixture(scope="function")
def trip_with_invitation(client, auth_headers, user_2, auth_headers_2):
    """
    Creates a trip (user_1=leader) with a pending invitation to user_2.

    Yields a dict:
        {
            "trip": <trip response dict>,
            "leader_headers": <auth headers for user_1>,
            "invitee_headers": <auth headers for user_2>,
            "invitee_id": <user_2 id string>,
        }
    """
    response = client.post(
        f"{TRIP_ENDPOINT}/create",
        json={"inventory": {}, "itinerary": {"isPublic": True, "totalMiles": 0, "days": []}},
        headers=auth_headers,
    )
    assert response.status_code == 201
    trip_data = json.loads(response.data)
    trip_id = trip_data["id"]

    inv_response = client.post(
        f"{TRIP_ENDPOINT}/{trip_id}/invite",
        json={"userId": str(user_2.id)},
        headers=auth_headers,
    )
    assert inv_response.status_code == 201

    yield {
        "trip": trip_data,
        "leader_headers": auth_headers,
        "invitee_headers": auth_headers_2,
        "invitee_id": str(user_2.id),
        "invitee_email": user_2.mail,
    }

    try:
        client.delete(f"{TRIP_ENDPOINT}/{trip_id}", headers=auth_headers)
    except Exception:
        pass


@pytest.fixture(scope="function")
def trip_with_user2_as_crew(client, auth_headers, user_2, auth_headers_2):
    """
    Creates a trip (user_1=leader), invites user_2, and has user_2 accept.

    Yields a dict:
        {
            "trip": <trip response dict>,
            "leader_headers": <auth headers for user_1>,
            "crew_headers": <auth headers for user_2>,
            "crew_id": <user_2 id string>,
        }
    """
    response = client.post(
        f"{TRIP_ENDPOINT}/create",
        json={"inventory": {}, "itinerary": {"isPublic": True, "totalMiles": 0, "days": []}},
        headers=auth_headers,
    )
    assert response.status_code == 201
    trip_data = json.loads(response.data)
    trip_id = trip_data["id"]

    inv_response = client.post(
        f"{TRIP_ENDPOINT}/{trip_id}/invite",
        json={"userId": str(user_2.id)},
        headers=auth_headers,
    )
    assert inv_response.status_code == 201

    accept_response = client.post(
        f"{TRIP_ENDPOINT}/{trip_id}/invitation",
        json={"accepted": True},
        headers=auth_headers_2,
    )
    assert accept_response.status_code == 200

    yield {
        "trip": trip_data,
        "leader_headers": auth_headers,
        "crew_headers": auth_headers_2,
        "crew_id": str(user_2.id),
        "crew_email": user_2.mail,
    }

    try:
        client.delete(f"{TRIP_ENDPOINT}/{trip_id}", headers=auth_headers)
    except Exception:
        pass


@pytest.fixture(scope="function")
def trip_with_crew(app, client, auth_headers):
    """
    Creates a trip (user_1 = leader) and a fresh crew member.

    Yields a dict:
        {
            "trip": <trip response dict>,
            "leader_headers": <auth headers for user_1>,
            "crew_headers": <auth headers for the crew user>,
        }

    Tears down both the crew user and the trip after the test.
    """
    # Create the trip (user_1 is the leader)
    response = client.post(
        f"{TRIP_ENDPOINT}/create",
        json={"inventory": {}, "itinerary": {"isPublic": True, "totalMiles": 0, "days": []}},
        headers=auth_headers,
    )
    assert response.status_code == 201
    trip_data = json.loads(response.data)
    trip_id = trip_data["id"]

    # Register a fresh crew user
    crew_data = {
        "mail": "crew.member@example.com",
        "pwd": "CrewPass9$",
        "phone": "+39099900003",
        "name": "Crew",
        "username": "crew_member_tmp",
    }
    client.post("/api/v1/auth/register", json=_registration(crew_data))

    with app.app_context():
        crew_user = _activate_user("crew.member@example.com")
        assert crew_user is not None
        crew_id = str(crew_user.id)
        crew_token = access_token_for(crew_user)

        # Directly insert crew membership (invitation flow is M3a)
        membership = TripMemberSchema().load({
            'user_id': crew_user.id,
            'trip_id': UUID(trip_id),
            'role': MemberRoleType.CREW.value,
        })
        _db.session.add(membership)
        _db.session.commit()

    yield {
        "trip": trip_data,
        "leader_headers": auth_headers,
        "crew_headers": {"Authorization": f"Bearer {crew_token}"},
    }

    # Cleanup crew user and trip
    with app.app_context():
        crew_user = _db.session.query(User).filter_by(id=UUID(crew_id)).first()
        if crew_user:
            _db.session.delete(crew_user)
            _db.session.commit()

    try:
        client.delete(f"{TRIP_ENDPOINT}/{trip_id}", headers=auth_headers)
    except:
        pass
