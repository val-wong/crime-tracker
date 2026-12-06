"""Contact / feedback endpoint.

Relays a visitor's submission straight to crimesignal@proton.me via
Resend (see app/services/email.py) -- there is no database table for
submissions, so nothing here persists beyond the outbound email.
"""

from fastapi import APIRouter, Depends, HTTPException

from app.config import Settings, get_settings
from app.schemas.contact import ContactRequest, ContactResponse
from app.services.email import EmailDeliveryError, send_contact_email

router = APIRouter(prefix="/api/contact", tags=["contact"])


@router.post("", response_model=ContactResponse)
def submit_contact(
    submission: ContactRequest, settings: Settings = Depends(get_settings)
) -> ContactResponse:
    try:
        send_contact_email(submission, settings=settings)
    except EmailDeliveryError:
        # Never relay provider detail to the client -- see
        # EmailDeliveryError's docstring in app/services/email.py.
        raise HTTPException(status_code=503, detail="Unable to send message right now.")
    return ContactResponse(success=True, message="Thanks for contacting CrimeSignal.")
