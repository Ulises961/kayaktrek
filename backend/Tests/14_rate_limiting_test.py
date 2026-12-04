import uuid

import flask
import pytest
from limits.storage import MemoryStorage
from limits.strategies import STRATEGIES

from Api.limiter import limiter, user_or_ip


@pytest.fixture(autouse=True)
def rate_limits_enabled(app):
    """Enable rate limiting for each test and reset storage before and after.

    TestingConfig sets RATELIMIT_ENABLED=False so init_app exits early, leaving
    several attributes unset. We replicate exactly what init_app would have done
    so the limiter behaves identically to production during these tests.
    """
    storage = MemoryStorage()
    limiter._storage = storage
    limiter._limiter = STRATEGIES["fixed-window"](storage)
    limiter._request_identifier = lambda: flask.request.endpoint or ""
    limiter.enabled = True
    limiter.initialized = True
    app.config["RATELIMIT_ENABLED"] = True

    yield

    limiter.enabled = False
    limiter.initialized = False
    limiter._request_identifier = None
    app.config["RATELIMIT_ENABLED"] = False
    limiter._storage = None
    limiter._limiter = None


class TestHealthRateLimitExemption:

    def test_health_is_exempt_from_the_default_rate_limit(self, client):
        """The 1000/hour default_limits would otherwise start throttling a
        compose/load-balancer healthcheck polling every few seconds (M11 §4)."""
        for _ in range(1005):
            r = client.get("/api/v1/health")
            assert r.status_code == 200


class TestLoginRateLimit:

    def test_login_rate_limited_after_threshold(self, client):
        """11th login attempt within a minute returns 429 with Retry-After header."""
        payload = {"mail": "nobody@example.com", "pwd": "x"}

        for _ in range(10):
            client.post("/api/v1/auth/login", json=payload)

        r = client.post("/api/v1/auth/login", json=payload)
        assert r.status_code == 429
        assert "Retry-After" in r.headers

    def test_login_within_limit_not_blocked(self, client):
        """Requests up to the limit are not blocked."""
        payload = {"mail": "nobody@example.com", "pwd": "x"}

        for _ in range(10):
            r = client.post("/api/v1/auth/login", json=payload)
            assert r.status_code != 429


class TestRegisterRateLimit:

    def test_register_rate_limited_after_threshold(self, client):
        """6th register attempt within an hour returns 429."""
        for i in range(5):
            s = uuid.uuid4().hex[:8]
            numeric = str(int(s, 16) % 100_000_000).zfill(8)
            client.post("/api/v1/auth/register", json={
                "mail": f"rl_{s}@example.com",
                "pwd": "Pass9$abc",
                "phone": f"+390{numeric}",
                "name": "RL",
                "username": f"rl_{s}",
            })

        s = uuid.uuid4().hex[:8]
        numeric = str(int(s, 16) % 100_000_000).zfill(8)
        r = client.post("/api/v1/auth/register", json={
            "mail": f"rl_{s}@example.com",
            "pwd": "Pass9$abc",
            "phone": f"+390{numeric}",
            "name": "RL",
            "username": f"rl_{s}",
        })
        assert r.status_code == 429
        assert "Retry-After" in r.headers


class TestForgotPasswordRateLimit:

    def test_forgot_password_rate_limited_after_threshold(self, client):
        """6th forgot-password request within an hour returns 429."""
        for _ in range(5):
            client.post("/api/v1/auth/forgot-password", json={"mail": "nobody@example.com"})

        r = client.post("/api/v1/auth/forgot-password", json={"mail": "nobody@example.com"})
        assert r.status_code == 429
        assert "Retry-After" in r.headers


class TestResendVerificationRateLimit:

    def test_resend_rate_limited_per_email(self, client):
        """4th resend for the same email address within an hour returns 429."""
        for _ in range(3):
            client.post("/api/v1/auth/resend-verification", json={"mail": "rate@example.com"})

        r = client.post("/api/v1/auth/resend-verification", json={"mail": "rate@example.com"})
        assert r.status_code == 429
        assert "Retry-After" in r.headers

    def test_resend_different_emails_not_cross_limited(self, client):
        """Resend limits are per-email: hitting the limit for one address
        does not affect a different address."""
        for _ in range(3):
            client.post("/api/v1/auth/resend-verification", json={"mail": "addr_a@example.com"})

        r = client.post("/api/v1/auth/resend-verification", json={"mail": "addr_b@example.com"})
        assert r.status_code != 429


class TestResendDeletionCancelRateLimit:

    def test_resend_deletion_cancel_rate_limited_per_email(self, client):
        """4th resend-deletion-cancel for the same email returns 429."""
        for _ in range(3):
            client.post("/api/v1/auth/resend-deletion-cancel", json={"mail": "rate@example.com"})

        r = client.post("/api/v1/auth/resend-deletion-cancel", json={"mail": "rate@example.com"})
        assert r.status_code == 429
        assert "Retry-After" in r.headers

    def test_resend_deletion_cancel_different_emails_not_cross_limited(self, client):
        """Limit is per-email: exhausting the limit for one address does not
        affect a different address."""
        for _ in range(3):
            client.post("/api/v1/auth/resend-deletion-cancel", json={"mail": "del_a@example.com"})

        r = client.post("/api/v1/auth/resend-deletion-cancel", json={"mail": "del_b@example.com"})
        assert r.status_code != 429


class TestRefreshRateLimit:

    def test_refresh_rate_limited_after_threshold(self, client):
        """11th refresh attempt within a minute returns 429, even with an invalid token —
        the limiter runs before the token is verified."""
        for _ in range(10):
            client.post("/api/v1/auth/refresh", json={"refresh_token": "invalid.token.here"})

        r = client.post("/api/v1/auth/refresh", json={"refresh_token": "invalid.token.here"})
        assert r.status_code == 429
        assert "Retry-After" in r.headers

    def test_refresh_within_limit_not_blocked(self, client):
        """Requests up to the limit are not blocked."""
        for _ in range(10):
            r = client.post("/api/v1/auth/refresh", json={"refresh_token": "invalid.token.here"})
            assert r.status_code != 429


class TestReAuthRateLimit:

    def test_re_auth_rate_limited_after_threshold(self, client, auth_headers):
        """11th re-auth attempt within a minute returns 429."""
        for _ in range(10):
            client.post(
                "/api/v1/user/me/re-auth",
                json={"password": "wrong"},
                headers=auth_headers,
            )

        r = client.post(
            "/api/v1/user/me/re-auth",
            json={"password": "wrong"},
            headers=auth_headers,
        )
        assert r.status_code == 429
        assert "Retry-After" in r.headers

    def test_re_auth_within_limit_not_blocked(self, client, auth_headers):
        """Requests up to the limit are not blocked."""
        for _ in range(10):
            r = client.post(
                "/api/v1/user/me/re-auth",
                json={"password": "wrong"},
                headers=auth_headers,
            )
            assert r.status_code != 429


class TestForwardedClientAddress:
    """Web requests reach the API from the Next.js server, so every web visitor shares one
    peer address. The frontend names the browser's address, proved by the shared secret."""

    SECRET = "s3cret-forwarding-key"

    @pytest.fixture(autouse=True)
    def forwarding_secret(self, monkeypatch):
        monkeypatch.setenv("CLIENT_FORWARDING_SECRET", self.SECRET)

    def _login(self, client, address, secret=SECRET):
        return client.post(
            "/api/v1/auth/login",
            json={"mail": "nobody@example.com", "pwd": "x"},
            headers={"X-Client-Forwarded": secret, "X-Client-IP": address},
        )

    def _exhaust(self, client, address, secret=SECRET):
        for _ in range(10):
            self._login(client, address, secret)

    def test_each_forwarded_address_has_its_own_limit(self, client):
        self._exhaust(client, "203.0.113.7")

        assert self._login(client, "203.0.113.7").status_code == 429
        assert self._login(client, "198.51.100.4").status_code != 429

    def test_a_forwarded_address_without_the_secret_is_ignored(self, client):
        """Otherwise a bot could name a new address per request and never be limited."""
        self._exhaust(client, "203.0.113.7", secret="wrong")

        assert self._login(client, "198.51.100.4", secret="wrong").status_code == 429

    def test_a_value_that_is_not_an_address_falls_back_to_the_peer(self, client):
        self._exhaust(client, "not-an-address")

        assert self._login(client, "another-non-address").status_code == 429

    def test_default_key_uses_the_forwarded_address(self, app):
        headers = {"X-Client-Forwarded": self.SECRET, "X-Client-IP": "2001:db8::1"}

        with app.test_request_context(headers=headers):
            assert user_or_ip() == "2001:db8::1"
