"use client";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// Links that download a file (route handlers) never navigate, so they must not start the bar.
const FILE_LINK = /\/(pdf|resume)$|\/documents\//;

/**
 * Slim top progress bar while the next page loads. Deliberately client-only (no loading.tsx): a route-level
 * loading boundary makes pages stream, which turns real 404s and sign-in redirects into HTTP 200s.
 */
export default function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [active, setActive] = useState(false);
  useEffect(() => setActive(false), [pathname, search]);

  useEffect(() => {
    let timer: number | undefined;
    // Capture phase: next/link calls preventDefault() on its own click handler, so bubbling would be too late.
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || FILE_LINK.test(url.pathname)) return;
      if (url.pathname === location.pathname && url.search === location.search) return;   // same page or #hash
      setActive(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setActive(false), 15000);   // safety net
    };
    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) setActive(false); };
    document.addEventListener("click", onClick, true);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pageshow", onPageShow);
      window.clearTimeout(timer);
    };
  }, []);

  return <div className={`nav-progress${active ? " active" : ""}`} aria-hidden="true" />;
}
