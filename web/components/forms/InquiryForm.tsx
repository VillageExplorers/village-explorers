"use client";

import { useRef, useState, type FormEvent } from "react";

/*
  Family inquiry: interface only.

  This form is NOT connected to any backend. Submitting validates the fields
  and shows a preview message; nothing is sent, stored or logged. It asks for
  age ranges only, never a child's name or details, so no children's
  information is collected even once it is connected.

  To connect later: post to a server action behind consent + privacy review
  (see docs/ARCHITECTURE.md, "Inquiries").
*/

const ages = ["2", "3", "4", "5", "6"];
const timeOptions = ["A few minutes most days", "A couple of longer sessions", "Mostly weekends", "It changes every week"];

type Errors = Partial<Record<"name" | "email" | "ages", string>>;

export function InquiryForm() {
  const [errors, setErrors] = useState<Errors>({});
  const [previewed, setPreviewed] = useState(false);
  const statusRef = useRef<HTMLDivElement>(null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next: Errors = {};
    if (!String(data.get("name") ?? "").trim()) next.name = "Please tell us your first name.";
    const email = String(data.get("email") ?? "").trim();
    if (!email) next.email = "Please add an email so we can reply.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = "That email doesn't look complete. Check for a missing @ or dot.";
    if (data.getAll("ages").length === 0) next.ages = "Choose at least one age.";
    setErrors(next);
    if (Object.keys(next).length > 0) {
      const first = Object.keys(next)[0];
      e.currentTarget.querySelector<HTMLElement>(first === "ages" ? "[name=ages]" : `#inq-${first}`)?.focus();
      setPreviewed(false);
      return;
    }
    setPreviewed(true);
    requestAnimationFrame(() => statusRef.current?.focus());
  }

  return (
    <form className="ve-form" noValidate onSubmit={onSubmit} aria-describedby="inq-status-note">
      <div className="ve-notice" id="inq-status-note">
        <p>
          <strong>Preview only.</strong> This form isn&apos;t connected yet, so nothing you type is sent or saved. Please don&apos;t
          enter your child&apos;s name or personal details.
        </p>
      </div>

      <div className="ve-field">
        <label className="ve-label" htmlFor="inq-name">
          Your first name
        </label>
        <input
          id="inq-name"
          name="name"
          className="ve-input"
          autoComplete="given-name"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? "inq-name-err" : undefined}
        />
        {errors.name ? (
          <p className="ve-error" id="inq-name-err">
            {errors.name}
          </p>
        ) : null}
      </div>

      <div className="ve-field">
        <label className="ve-label" htmlFor="inq-email">
          Email
        </label>
        <input
          id="inq-email"
          name="email"
          type="email"
          className="ve-input"
          autoComplete="email"
          inputMode="email"
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "inq-email-err" : undefined}
        />
        {errors.email ? (
          <p className="ve-error" id="inq-email-err">
            {errors.email}
          </p>
        ) : null}
      </div>

      <fieldset className="ve-chips" aria-describedby={errors.ages ? "inq-ages-err" : "inq-ages-hint"}>
        <legend className="ve-label">How old are your children?</legend>
        <p className="ve-hint" id="inq-ages-hint" style={{ width: "100%", marginTop: "-0.25rem" }}>
          Ages only. Choose all that apply.
        </p>
        {ages.map((a) => (
          <label key={a} className="ve-chip">
            <input type="checkbox" name="ages" value={a} id={`inq-age-${a}`} />
            <span>{a}</span>
          </label>
        ))}
        {errors.ages ? (
          <p className="ve-error" id="inq-ages-err" style={{ width: "100%" }}>
            {errors.ages}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="ve-chips">
        <legend className="ve-label">What does learning time look like in your week?</legend>
        {timeOptions.map((t, i) => (
          <label key={t} className="ve-chip">
            <input type="radio" name="time" value={t} id={`inq-time-${i}`} />
            <span>{t}</span>
          </label>
        ))}
      </fieldset>

      <div className="ve-field">
        <label className="ve-label" htmlFor="inq-hopes">
          What are you hoping Village Explorers could help with?
        </label>
        <p className="ve-hint" id="inq-hopes-hint">
          Optional. Keep it general; please leave out names and health details.
        </p>
        <textarea id="inq-hopes" name="hopes" className="ve-textarea" aria-describedby="inq-hopes-hint" />
      </div>

      <div className="ve-actions">
        <button type="submit" className="ve-btn">
          Send to Village Explorers
        </button>
      </div>

      <div ref={statusRef} tabIndex={-1} aria-live="polite">
        {previewed ? (
          <div className="ve-notice">
            <p>
              <strong>Everything looks complete, but nothing was sent.</strong> Inquiries aren&apos;t being collected yet. When
              this form is connected, Bianca and Alex will receive it and reply by email.
            </p>
          </div>
        ) : null}
      </div>
    </form>
  );
}
