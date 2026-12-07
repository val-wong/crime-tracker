// Lightweight client-side validation mirroring the backend's own
// constraints (backend/app/schemas/contact.py::ContactRequest) -- just
// enough to catch obvious mistakes before a round trip. Deliberately
// not a full re-implementation of RFC-grade email validation: the
// form's `type="email"` input already gets native browser validation
// for that, and the backend (via Pydantic's EmailStr) remains the
// actual source of truth.

export interface ContactFormFields {
  name: string;
  email: string;
  message: string;
}

// Returns an error message describing the first violated rule, or
// `null` when the fields are acceptable to submit.
export function validateContactForm(fields: ContactFormFields): string | null {
  const name = fields.name.trim();
  const email = fields.email.trim();
  const message = fields.message.trim();

  if (!name) {
    return "Please enter your name.";
  }
  if (name.length > 100) {
    return "Name must be 100 characters or fewer.";
  }
  if (!email) {
    return "Please enter your email address.";
  }
  if (!/\S+@\S+\.\S+/.test(email)) {
    return "Please enter a valid email address.";
  }
  if (message.length < 10) {
    return "Message must be at least 10 characters.";
  }
  if (message.length > 5000) {
    return "Message must be 5000 characters or fewer.";
  }

  return null;
}
