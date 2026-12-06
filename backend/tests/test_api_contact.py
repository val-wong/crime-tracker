"""POST /api/contact -- see app/api/contact.py.

Doesn't touch the database (there's no Contact table -- see
app/schemas/contact.py), so unlike most other API tests here this one
doesn't need the `db` fixture. Email delivery itself is exercised at
the service layer in test_email_service.py; these tests stub
app.api.contact.send_contact_email so they stay fast and never make a
real network call.
"""

from fastapi.testclient import TestClient

from app.api import contact as contact_module
from app.main import app
from app.services.email import EmailDeliveryError

client = TestClient(app)

VALID_PAYLOAD = {
    "name": "Jane Doe",
    "email": "jane@example.com",
    "reason": "bug",
    "message": "The map doesn't load incidents west of the river.",
}


def test_contact_succeeds_when_email_is_sent(monkeypatch):
    sent = {}

    def fake_send(submission, *, settings):
        sent["submission"] = submission

    monkeypatch.setattr(contact_module, "send_contact_email", fake_send)

    response = client.post("/api/contact", json=VALID_PAYLOAD)

    assert response.status_code == 200
    assert response.json() == {
        "success": True,
        "message": "Thanks for contacting CrimeSignal.",
    }
    assert sent["submission"].email == "jane@example.com"


def test_contact_returns_503_without_provider_detail_when_delivery_fails(monkeypatch):
    def fake_send(submission, *, settings):
        raise EmailDeliveryError("Resend rejected the request: invalid API key abc123")

    monkeypatch.setattr(contact_module, "send_contact_email", fake_send)

    response = client.post("/api/contact", json=VALID_PAYLOAD)

    assert response.status_code == 503
    body = response.json()
    # Never relay the provider's response, API key, or any internal
    # detail to the client -- see EmailDeliveryError's docstring.
    assert "abc123" not in response.text
    assert "Resend" not in response.text
    assert body["detail"] == "Unable to send message right now."


def test_contact_rejects_invalid_email(monkeypatch):
    monkeypatch.setattr(contact_module, "send_contact_email", lambda *a, **k: None)

    response = client.post("/api/contact", json={**VALID_PAYLOAD, "email": "not-an-email"})

    assert response.status_code == 422


def test_contact_rejects_unknown_reason(monkeypatch):
    monkeypatch.setattr(contact_module, "send_contact_email", lambda *a, **k: None)

    response = client.post("/api/contact", json={**VALID_PAYLOAD, "reason": "complaint"})

    assert response.status_code == 422


def test_contact_rejects_too_short_message(monkeypatch):
    monkeypatch.setattr(contact_module, "send_contact_email", lambda *a, **k: None)

    response = client.post("/api/contact", json={**VALID_PAYLOAD, "message": "too short"})

    assert response.status_code == 422


def test_contact_rejects_empty_name(monkeypatch):
    monkeypatch.setattr(contact_module, "send_contact_email", lambda *a, **k: None)

    response = client.post("/api/contact", json={**VALID_PAYLOAD, "name": ""})

    assert response.status_code == 422
