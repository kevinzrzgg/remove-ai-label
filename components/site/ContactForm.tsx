"use client";

import { useState, type FormEvent } from "react";

import type { UiStrings } from "@/lib/ui-strings";

type Status = "idle" | "sending" | "stored" | "error";

/** The contact form the chrome contract requires: name (optional), a reply
 * email, the message, one submit button and a polite status line. It posts to
 * the site's own Worker, which stores the message in its database and answers
 * whether it was kept. */
export function ContactForm({ strings: t }: { strings: UiStrings }) {
  const [status, setStatus] = useState<Status>("idle");
  const [note, setNote] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!email) {
      setStatus("error");
      setNote(t.formEmailRequired);
      return;
    }
    if (!message) {
      setStatus("error");
      setNote(t.formMessageRequired);
      return;
    }
    setStatus("sending");
    setNote(t.formSending);
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") ?? "").trim(),
          email,
          message,
        }),
      });
      const json = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null;
      if (res.status === 429 || json?.error === "rate_limited") {
        setStatus("error");
        setNote(t.formRateLimited);
      } else if (res.ok && json?.ok) {
        setStatus("stored");
        setNote(t.formStored);
        form.reset();
      } else {
        setStatus("error");
        setNote(t.formError);
      }
    } catch {
      setStatus("error");
      setNote(t.formError);
    }
  }

  return (
    <form data-shipsite-contact className="contact-form" onSubmit={submit}>
      <div className="field">
        <label htmlFor="contact-name">
          {t.formName} <span className="field-soft">({t.formNameOptional})</span>
        </label>
        <input id="contact-name" name="name" type="text" autoComplete="name" />
      </div>
      <div className="field">
        <label htmlFor="contact-email">{t.formEmail}</label>
        <input id="contact-email" name="email" type="email" required autoComplete="email" />
      </div>
      <div className="field">
        <label htmlFor="contact-message">{t.formMessage}</label>
        <textarea id="contact-message" name="message" rows={6} required />
      </div>
      <button type="submit" className="btn pri btn-full" disabled={status === "sending"} aria-busy={status === "sending"}>
        {status === "sending" ? t.formSending : t.formSend}
      </button>
      <p className="form-status" data-shipsite-status role="status" aria-live="polite" data-state={status}>
        {note}
      </p>
    </form>
  );
}
