"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type AdminTabItem = { href: string; label: string; badge?: number; exact?: boolean };

/** Admin sidebar: highlights the current section (needs the pathname, hence a client component). */
export default function AdminTabs({ items, label, horizontal = false }: { items: AdminTabItem[]; label: string; horizontal?: boolean }) {
  const pathname = usePathname() ?? "";
  return (
    <nav className={horizontal ? "admin-side admin-side-row" : "admin-side"} aria-label={label}>
      {items.map((i) => {
        const active = i.exact ? pathname === i.href : pathname === i.href || pathname.startsWith(`${i.href}/`);
        return (
          <Link key={i.href} href={i.href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>
            <span>{i.label}</span>
            {i.badge ? <span className="side-badge">{i.badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
