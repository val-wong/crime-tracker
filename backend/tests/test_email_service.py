"""app/services/email.py -- Resend API relay for Contact form
submissions. Uses httpx.MockTransport (built into httpx, no extra test
dependency) so these never make a real network call.
"""

import json

import httpx
import pytest

from app.config import Settings
from app.schemas.contact import ContactRequest
from app.services.email import EmailDeliveryError, send_contact_email

VALID_SUBMISSION = ContactRequest(
    name="Jane Doe",
    email="jane@example.com",
    reason="data_issue",
    message="One of the incident pins looks misplaced near the river.",
)


def _settings(**overrides) -> Settings:
    defaults = {
        "resend_api_key": "test-key",
        "contact_recipient_email": "crimesignal@proton.me",
        "contact_sender_email": "CrimeSignal <contact@crimesignal.app>",
    }
    defaults.update(overrides)
    return Settings(**defaults)


def test_sends_expected_request_to_resend():
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["request"] = request
        return httpx.Response(200, json={"id": "abc"})

    client = httpx.Client(transport=httpx.MockTransport(handler))

    send_contact_email(VALID_SUBMISSION, settings=_settings(), client=client)

    request = captured["request"]
    assert request.url == "https://api.resend.com/emails"
    assert request.headers["authorization"] == "Bearer test-key"

    payload = json.loads(request.content)
    assert payload["to"] == ["crimesignal@proton.me"]
    assert payload["from"] == "CrimeSignal <contact@crimesignal.app>"
    assert payload["reply_to"] == "jane@example.com"
    assert "data_issue" in payload["subject"]


def test_escapes_html_in_user_supplied_fields():
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["request"] = request
        return httpx.Response(200, json={"id": "abc"})

    client = httpx.Client(transport=httpx.MockTransport(handler))

    malicious = ContactRequest(
        name="<script>alert(1)</script>",
        email="jane@example.com",
        reason="other",
        message="Here is my report: <img src=x onerror=alert(1)> more than ten chars",
    )

    send_contact_email(malicious, settings=_settings(), client=client)

    payload = json.loads(captured["request"].content)
    assert "<script>" not in payload["html"]
    assert "&lt;script&gt;" in payload["html"]
    assert "onerror" not in payload["html"] or "&lt;img" in payload["html"]


def test_raises_email_delivery_error_when_api_key_missing():
    client = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(200)))

    with pytest.raises(EmailDeliveryError):
        send_contact_email(VALID_SUBMISSION, settings=_settings(resend_api_key=None), client=client)


def test_raises_email_delivery_error_on_non_2xx_response():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(422, json={"message": "invalid from address"})

    client = httpx.Client(transport=httpx.MockTransport(handler))

    with pytest.raises(EmailDeliveryError):
        send_contact_email(VALID_SUBMISSION, settings=_settings(), client=client)


def test_raises_email_delivery_error_on_transport_failure():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("boom")

    client = httpx.Client(transport=httpx.MockTransport(handler))

    with pytest.raises(EmailDeliveryError):
        send_contact_email(VALID_SUBMISSION, settings=_settings(), client=client)
