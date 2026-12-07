import { useEffect, useRef, useState, type FormEvent } from "react";

import { submitContact } from "../api/client";
import type { ContactReason } from "../api/types";
import { validateContactForm } from "../utils/validateContactForm";

interface ContactModalProps {
  onClose: () => void;
}

const REASON_OPTIONS: { value: ContactReason; label: string }[] = [
  { value: "suggestion", label: "Suggestion" },
  { value: "data_issue", label: "Data issue" },
  { value: "bug", label: "Bug" },
  { value: "collaboration", label: "Collaboration" },
  { value: "other", label: "Other" },
];

type SubmitStatus = "idle" | "submitting" | "success" | "error";

export default function ContactModal({ onClose }: ContactModalProps) {
  const nameInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState<ContactReason | "">("");
  const [message, setMessage] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [status, setStatus] = useState<SubmitStatus>("idle");

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  // Escape-to-close + a minimal Tab focus trap, mirroring
  // IncidentDetail.tsx's own dialog (see that component for the fuller
  // rationale) -- duplicated in full here rather than extracted into a
  // shared hook, to keep this change scoped to the Contact feature.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Clears any previously shown validation/submission error as soon as
  // the visitor starts correcting a field, rather than leaving a stale
  // message on screen until the next submit attempt.
  function clearFeedback() {
    setValidationError(null);
    setStatus((prev) => (prev === "error" ? "idle" : prev));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (status === "submitting") return;

    if (!reason) {
      setValidationError("Please select a reason.");
      return;
    }
    const fieldError = validateContactForm({ name, email, message });
    if (fieldError) {
      setValidationError(fieldError);
      return;
    }

    setValidationError(null);
    setStatus("submitting");
    try {
      await submitContact({
        name: name.trim(),
        email: email.trim(),
        reason,
        message: message.trim(),
      });
      setStatus("success");
    } catch {
      // Generic by design -- never surface the underlying ApiError (or
      // whatever the backend's 503 detail says) to the visitor. See
      // backend/app/services/email.py::EmailDeliveryError's docstring
      // for why the backend itself withholds that detail too.
      setStatus("error");
    }
  }

  return (
    <div
      ref={panelRef}
      className="contact-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-modal-title"
    >
      <button
        type="button"
        className="contact-modal__close"
        onClick={onClose}
        aria-label="Close contact form"
      >
        ×
      </button>

      <h2 id="contact-modal-title" className="contact-modal__title">
        Contact CrimeSignal
      </h2>

      {status === "success" ? (
        <div className="contact-form__success" role="status">
          <p>Thanks for reaching out — your message has been sent.</p>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      ) : (
        <>
          <p className="contact-modal__intro">
            Questions, suggestions, data corrections, or collaboration ideas are welcome.
          </p>

          <form
            className="contact-form"
            onSubmit={handleSubmit}
            aria-label="Contact CrimeSignal"
            // Browser-native validation bubbles are inconsistent across
            // browsers and bypass our own error text (and its
            // role="alert") -- `required`/`maxLength`/etc. stay on the
            // fields for their semantic/assistive-tech value, but
            // validateContactForm below is the single source of actual
            // validation feedback.
            noValidate
          >
            <div className="contact-form__field">
              <label htmlFor="contact-name">Name</label>
              <input
                id="contact-name"
                ref={nameInputRef}
                type="text"
                value={name}
                maxLength={100}
                required
                autoComplete="name"
                disabled={status === "submitting"}
                onChange={(e) => {
                  setName(e.target.value);
                  clearFeedback();
                }}
              />
            </div>

            <div className="contact-form__field">
              <label htmlFor="contact-email">Email</label>
              <input
                id="contact-email"
                type="email"
                value={email}
                required
                autoComplete="email"
                disabled={status === "submitting"}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFeedback();
                }}
              />
            </div>

            <div className="contact-form__field">
              <label htmlFor="contact-reason">Reason</label>
              <select
                id="contact-reason"
                value={reason}
                required
                disabled={status === "submitting"}
                onChange={(e) => {
                  setReason(e.target.value as ContactReason);
                  clearFeedback();
                }}
              >
                <option value="" disabled>
                  Select a reason
                </option>
                {REASON_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="contact-form__field">
              <label htmlFor="contact-message">Message</label>
              <textarea
                id="contact-message"
                value={message}
                minLength={10}
                maxLength={5000}
                rows={5}
                required
                disabled={status === "submitting"}
                onChange={(e) => {
                  setMessage(e.target.value);
                  clearFeedback();
                }}
              />
            </div>

            {(validationError || status === "error") && (
              <p className="contact-form__error" role="alert">
                {validationError ??
                  "Something went wrong sending your message. Please try again in a moment."}
              </p>
            )}

            <div className="contact-form__actions">
              <button
                type="submit"
                disabled={status === "submitting"}
                aria-busy={status === "submitting"}
              >
                {status === "submitting" ? "Sending…" : "Send message"}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
