import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import ContactModal from "./ContactModal";

const VALID = {
  name: "Jane Doe",
  email: "jane@example.com",
  reason: "Bug",
  message: "The map doesn't load incidents west of the river.",
};

function mockContactFetch(impl: (body: unknown) => { ok: boolean; status?: number }) {
  vi.stubGlobal(
    "fetch",
    vi.fn((_url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(init.body as string) : undefined;
      const result = impl(body);
      if (!result.ok) {
        return Promise.resolve({
          ok: false,
          status: result.status ?? 503,
          json: () => Promise.resolve({ detail: "Unable to send message right now." }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({ success: true, message: "Thanks for contacting CrimeSignal." }),
      });
    }),
  );
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Name"), VALID.name);
  await user.type(screen.getByLabelText("Email"), VALID.email);
  await user.selectOptions(screen.getByLabelText("Reason"), VALID.reason);
  await user.type(screen.getByLabelText("Message"), VALID.message);
}

describe("ContactModal", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the intro copy and every required field", () => {
    render(<ContactModal onClose={vi.fn()} />);

    expect(
      screen.getByText(
        "Questions, suggestions, data corrections, or collaboration ideas are welcome.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Reason")).toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send message" })).toBeInTheDocument();
  });

  it("offers the four specific reasons plus Other", () => {
    render(<ContactModal onClose={vi.fn()} />);

    for (const label of ["Suggestion", "Data issue", "Bug", "Collaboration", "Other"]) {
      expect(screen.getByRole("option", { name: label })).toBeInTheDocument();
    }
  });

  it("closes on Escape and via the close button", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ContactModal onClose={onClose} />);

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Close contact form" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("rejects submission with no fields filled in, without calling the API", async () => {
    mockContactFetch(() => ({ ok: true }));
    const user = userEvent.setup();
    render(<ContactModal onClose={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Send message" }));

    expect(screen.getByRole("alert")).toHaveTextContent(/select a reason/i);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a message that is too short", async () => {
    mockContactFetch(() => ({ ok: true }));
    const user = userEvent.setup();
    render(<ContactModal onClose={vi.fn()} />);

    await user.type(screen.getByLabelText("Name"), VALID.name);
    await user.type(screen.getByLabelText("Email"), VALID.email);
    await user.selectOptions(screen.getByLabelText("Reason"), VALID.reason);
    await user.type(screen.getByLabelText("Message"), "too short");
    await user.click(screen.getByRole("button", { name: "Send message" }));

    expect(screen.getByRole("alert")).toHaveTextContent(/at least 10 characters/i);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects an invalid email address", async () => {
    mockContactFetch(() => ({ ok: true }));
    const user = userEvent.setup();
    render(<ContactModal onClose={vi.fn()} />);

    await user.type(screen.getByLabelText("Name"), VALID.name);
    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.selectOptions(screen.getByLabelText("Reason"), VALID.reason);
    await user.type(screen.getByLabelText("Message"), VALID.message);
    await user.click(screen.getByRole("button", { name: "Send message" }));

    expect(screen.getByRole("alert")).toHaveTextContent(/valid email/i);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("submits the expected payload to POST /api/contact and shows a friendly success message", async () => {
    let capturedBody: unknown;
    mockContactFetch((body) => {
      capturedBody = body;
      return { ok: true };
    });
    const user = userEvent.setup();
    render(<ContactModal onClose={vi.fn()} />);

    await fillValidForm(user);
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/sent/i));
    expect(capturedBody).toEqual({
      name: "Jane Doe",
      email: "jane@example.com",
      reason: "bug",
      message: VALID.message,
    });
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toContain("/api/contact");
    expect(init.method).toBe("POST");
  });

  it("disables the submit button while the request is in flight", async () => {
    let resolveFetch!: (value: { ok: boolean; json: () => Promise<unknown> }) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise((resolve) => {
            resolveFetch = resolve;
          }),
      ),
    );
    const user = userEvent.setup();
    render(<ContactModal onClose={vi.fn()} />);

    await fillValidForm(user);
    const submitButton = screen.getByRole("button", { name: "Send message" });
    await user.click(submitButton);

    expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();

    // Clicking again while in flight must not fire a second request.
    await user.click(screen.getByRole("button", { name: "Sending…" }));
    expect(fetch).toHaveBeenCalledTimes(1);

    resolveFetch({
      ok: true,
      json: () => Promise.resolve({ success: true, message: "Thanks for contacting CrimeSignal." }),
    });
    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());
  });

  it("shows a generic failure message on a backend error, without exposing response detail", async () => {
    mockContactFetch(() => ({ ok: false, status: 503 }));
    const user = userEvent.setup();
    render(<ContactModal onClose={vi.fn()} />);

    await fillValidForm(user);
    await user.click(screen.getByRole("button", { name: "Send message" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/something went wrong sending your message/i);
    expect(alert.textContent).not.toMatch(/Unable to send message right now/);
    expect(screen.getByRole("button", { name: "Send message" })).not.toBeDisabled();
  });

  it("lets the visitor retry after a failed submission", async () => {
    let shouldFail = true;
    mockContactFetch(() => (shouldFail ? { ok: false, status: 503 } : { ok: true }));
    const user = userEvent.setup();
    render(<ContactModal onClose={vi.fn()} />);

    await fillValidForm(user);
    await user.click(screen.getByRole("button", { name: "Send message" }));
    await screen.findByRole("alert");

    shouldFail = false;
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/sent/i));
  });
});
