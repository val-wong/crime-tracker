"""Relays Contact form submissions to crimesignal@proton.me via Resend's
HTTPS API (never SMTP -- see app/api/contact.py).

Talks to the network (via httpx, the same library app/adapters/chicago.py
uses) and to nothing else; it has no knowledge of the request/response
schemas or HTTP status codes, which stay in app/api/contact.py.

Never logs message contents or the API key -- a visitor's submission
may contain sensitive detail (e.g. a data-correction report tied to a
real incident) and the API key is a credential -- only metadata (the
reason code, success/failure) is logged.
"""

import html
import logging
from typing import Optional

import httpx

from app.config import Settings
from app.schemas.contact import ContactRequest

logger = logging.getLogger(__name__)

RESEND_API_URL = "https://api.resend.com/emails"


class EmailDeliveryError(Exception):
    """The email provider request failed or was rejected.

    Callers (see app/api/contact.py) should catch this and return a
    generic 503 -- never relay the provider's response body, status
    detail, or this exception's own message to the client, since
    Resend error payloads can echo back request details.
    """


def send_contact_email(
    submission: ContactRequest,
    *,
    settings: Settings,
    client: Optional[httpx.Client] = None,
    request_timeout: float = 10.0,
) -> None:
    """Send one Contact form submission to settings.contact_recipient_email.

    Raises EmailDeliveryError on any failure (missing API key, network
    error, non-2xx response) -- see that class's docstring for why
    callers must not expose the underlying detail to the client.
    """
    if not settings.resend_api_key:
        logger.error("Contact email not sent: RESEND_API_KEY is not configured")
        raise EmailDeliveryError("email provider is not configured")

    # Escaped before interpolation into the HTML body -- these are all
    # visitor-supplied (see app/schemas/contact.py) and must never be
    # able to inject markup into the email client that renders this.
    safe_name = html.escape(submission.name)
    safe_email = html.escape(submission.email)
    safe_reason = html.escape(submission.reason.value)
    safe_message = html.escape(submission.message).replace("\n", "<br>")

    html_body = (
        f"<p><strong>Name:</strong> {safe_name}</p>"
        f"<p><strong>Email:</strong> {safe_email}</p>"
        f"<p><strong>Reason:</strong> {safe_reason}</p>"
        f"<p><strong>Message:</strong></p>"
        f"<p>{safe_message}</p>"
    )

    payload = {
        "from": settings.contact_sender_email,
        "to": [settings.contact_recipient_email],
        "reply_to": submission.email,
        "subject": f"CrimeSignal contact form: {submission.reason.value}",
        "html": html_body,
    }

    owns_client = client is None
    http_client = client or httpx.Client()
    try:
        response = http_client.post(
            RESEND_API_URL,
            json=payload,
            headers={"Authorization": f"Bearer {settings.resend_api_key}"},
            timeout=request_timeout,
        )
        response.raise_for_status()
    except httpx.HTTPError:
        # logger.exception() logs the traceback for operators to
        # diagnose, but the message itself carries no request/response
        # detail -- Resend error bodies and the Authorization header
        # must never reach the log (see module docstring).
        logger.exception("Contact email delivery failed (reason=%s)", submission.reason.value)
        raise EmailDeliveryError("failed to send contact email") from None
    finally:
        if owns_client:
            http_client.close()

    logger.info("Contact email sent (reason=%s)", submission.reason.value)
