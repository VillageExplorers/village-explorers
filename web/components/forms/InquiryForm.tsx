"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { submitInquiryAction, type InquiryState } from "@/app/(public)/inquiry/actions";
import { Leafy } from "@/components/ui/Leafy";

/*
  Family inquiry. Submits to a server action that stores it for Bianca and
  Alex (owners and admins only). It asks for age ranges only, never a child's
  name or details. While the platform is in testing, the notice asks people
  to use made-up details.
*/

const ages = ["0–6 months", "6–12 months", "1–2", "2–3", "4–5"];
const timeOptions = ["A few minutes most days", "A couple of longer sessions", "Mostly weekends", "It changes every week"];

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Leafy arrangement="c">
      <button type="submit" className="ve-btn" disabled={pending} aria-busy={pending}>
        {pending ? "Sending…" : "Send to Village Explorers"}
      </button>
    </Leafy>
  );
}

export function InquiryForm({ stamp }: { stamp: string }) {
  const [state, action] = useActionState<InquiryState, FormData>(submitInquiryAction, undefined);
  const statusRef = useRef<HTMLDivElement>(null);
  const errors = state?.fields ?? {};

  useEffect(() => {
    if (state?.ok || state?.error) statusRef.current?.focus();
    else if (state?.fields) {
      const first = Object.keys(state.fields)[0];
      document.querySelector<HTMLElement>(first === "ages" ? "[name=ages]" : `#inq-${first}`)?.focus();
    }
  }, [state]);

  if (state?.ok) {
    return (
      <div ref={statusRef} tabIndex={-1} className="ve-notice" role="status" data-testid="inquiry-sent">
        <p><strong>Thank you. Your inquiry is with Bianca and Alex.</strong> They&apos;ll reply by email, usually within two working days.</p>
      </div>
    );
  }

  return (
    <form className="ve-form" noValidate action={action} aria-describedby="inq-status-note">
      <div className="ve-notice" id="inq-status-note">
        <p>
          <strong>Testing period.</strong> Village Explorers isn&apos;t open to families yet. Please use made-up details, and
          don&apos;t enter your child&apos;s name or any health information.
        </p>
      </div>
      <input type="hidden" name="stamp" value={stamp} />
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label htmlFor="inq-website">Leave this empty</label>
        <input id="inq-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="ve-field">
        <label className="ve-label" htmlFor="inq-name">Your first name</label>
        <input id="inq-name" name="name" className="ve-input" autoComplete="given-name" maxLength={120}
          aria-invalid={errors.name ? true : undefined} aria-describedby={errors.name ? "inq-name-err" : undefined} />
        {errors.name ? <p className="ve-error" id="inq-name-err">{errors.name}</p> : null}
      </div>

      <div className="ve-field">
        <label className="ve-label" htmlFor="inq-email">Email</label>
        <input id="inq-email" name="email" type="email" className="ve-input" autoComplete="email" inputMode="email" maxLength={254}
          aria-invalid={errors.email ? true : undefined} aria-describedby={errors.email ? "inq-email-err" : undefined} />
        {errors.email ? <p className="ve-error" id="inq-email-err">{errors.email}</p> : null}
      </div>

      <fieldset className="ve-chips" aria-describedby={errors.ages ? "inq-ages-err" : "inq-ages-hint"}>
        <legend className="ve-label">How old are your children?</legend>
        <p className="ve-hint" id="inq-ages-hint" style={{ width: "100%", marginTop: "-0.25rem" }}>Ages only. Choose all that apply.</p>
        {ages.map((a, i) => (
          <label key={a} className="ve-chip"><input type="checkbox" name="ages" value={a} id={`inq-age-${i}`} /><span>{a}</span></label>
        ))}
        {errors.ages ? <p className="ve-error" id="inq-ages-err" style={{ width: "100%" }}>{errors.ages}</p> : null}
      </fieldset>

      <fieldset className="ve-chips">
        <legend className="ve-label">What does learning time look like in your week?</legend>
        {timeOptions.map((t, i) => (
          <label key={t} className="ve-chip"><input type="radio" name="time" value={t} id={`inq-time-${i}`} /><span>{t}</span></label>
        ))}
      </fieldset>

      <div className="ve-field">
        <label className="ve-label" htmlFor="inq-hopes">What are you hoping Village Explorers could help with?</label>
        <p className="ve-hint" id="inq-hopes-hint">Optional. Keep it general; please leave out names and health details.</p>
        <textarea id="inq-hopes" name="hopes" className="ve-textarea" maxLength={3000} aria-describedby="inq-hopes-hint" />
      </div>

      <div className="ve-field">
        <label className="ve-label" htmlFor="inq-heard">How did you hear about us? (optional)</label>
        <input id="inq-heard" name="heard" className="ve-input" maxLength={200} />
      </div>

      <label className="ve-check" htmlFor="inq-consent">
        <input type="checkbox" id="inq-consent" name="consent" aria-invalid={errors.consent ? true : undefined}
          aria-describedby={errors.consent ? "inq-consent-err" : undefined} />
        <span>Village Explorers may email me about this inquiry. My details are seen only by the founders and are never shared.</span>
      </label>
      {errors.consent ? <p className="ve-error" id="inq-consent-err">{errors.consent}</p> : null}

      <div className="ve-actions"><Submit /></div>

      <div ref={statusRef} tabIndex={-1} aria-live="polite">
        {state?.error ? <p className="ve-error" role="alert">{state.error}</p> : null}
      </div>
    </form>
  );
}
