"""Request/response schemas for POST /api/contact -- see app/api/contact.py.

Not backed by a database table (see app/services/email.py): a
submission is relayed directly to crimesignal@proton.me via email and
never persisted, so there's no models.enums entry for ``reason`` the
way there is for DB-backed fields elsewhere in app/models/enums.py.
"""

import enum

from pydantic import BaseModel, EmailStr, Field


class ContactReason(str, enum.Enum):
    SUGGESTION = "suggestion"
    DATA_ISSUE = "data_issue"
    BUG = "bug"
    COLLABORATION = "collaboration"
    OTHER = "other"


class ContactRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    reason: ContactReason
    message: str = Field(min_length=10, max_length=5000)


class ContactResponse(BaseModel):
    success: bool = True
    message: str = "Thanks for contacting CrimeSignal."
