"use client";
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const BUSY = "is-pending";

function clearAll() {
  document.querySelectorAll<HTMLFormElement>("form[data-pending]").forEach((f) => f.removeAttribute("data-pending"));
  document.querySelectorAll<HTMLElement>(`.${BUSY}`).forEach((b) => { b.classList.remove(BUSY); b.removeAttribute("aria-busy"); });
}

/**
 * Site-wide submit feedback, so every form gets it without per-form code. On submit the pressed button shows a
 * spinner and further submits of the same form are ignored (no double posts). Every form here ends in a
 * navigation (redirect with a flash message, or a GET search), so the state clears when the URL changes.
 * The button is NOT disabled: a disabled submitter would drop its name/value (e.g. intent=draft|submit).
 * Forms that finish without navigating manage their own state and opt out with data-no-pending.
 */
export default function FormPending() {
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(clearAll, [pathname, search]);

  useEffect(() => {
    let timer: number | undefined;
    // Capture phase on document runs before React's own listeners on the root, so a repeat submit can be stopped.
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement) || form.hasAttribute("data-no-pending")) return;
      if (form.hasAttribute("data-pending")) { e.preventDefault(); e.stopPropagation(); return; }
      form.setAttribute("data-pending", "");
      const btn = e.submitter instanceof HTMLElement ? e.submitter : form.querySelector<HTMLElement>('[type="submit"]');
      btn?.classList.add(BUSY);
      btn?.setAttribute("aria-busy", "true");
      window.clearTimeout(timer);
      timer = window.setTimeout(clearAll, 20000); // safety net if a request never completes
    };
    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) clearAll(); }; // back/forward cache
    // A server action that fails the same way twice redirects to the SAME url (e.g. ?error=err.rate_limited), so the
    // url effect above never re-runs. The action's POST is a fetch: clear once a fetch that started after the
    // submit has finished (its response already carries the redirect + new page, rendered moments later).
    let submittedAt = 0, actionUrl = "";
    const onSubmitTime = () => { submittedAt = performance.now(); actionUrl = location.href.split("#")[0]; };
    const observer = typeof PerformanceObserver === "function" ? new PerformanceObserver((list) => {
      if (!submittedAt) return;
      // Server actions POST to the page's own url; prefetches (?_rsc=…) and other fetches are ignored.
      const done = list.getEntries().some((en) => (en as PerformanceResourceTiming).initiatorType === "fetch"
        && en.startTime >= submittedAt && en.name.split("#")[0] === actionUrl);
      if (done) { submittedAt = 0; window.setTimeout(clearAll, 300); }
    }) : null;
    try { observer?.observe({ type: "resource", buffered: false }); } catch { /* unsupported: url change + timer still clear it */ }
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("submit", onSubmitTime);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("submit", onSubmitTime);
      window.removeEventListener("pageshow", onPageShow);
      observer?.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  return null;
}
