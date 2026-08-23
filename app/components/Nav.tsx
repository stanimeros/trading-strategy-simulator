"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/data", label: "Δεδομένα" },
  { href: "/optimize", label: "Στρατηγικές" },
  { href: "/simulator", label: "Δοκιμή" },
  { href: "/portfolio", label: "Χαρτοφυλάκιο" },
];

// Rendered once in app/layout.tsx so all 4 app pages share it — hidden on /login since
// that's the pre-authentication entry point, not part of the 4-page flow.
export default function Nav() {
  const pathname = usePathname();
  if (pathname === "/login") return null;

  return (
    <nav className="border-b border-border bg-background">
      <div className="max-w-[1400px] mx-auto px-6 flex items-center gap-1 h-12">
        {LINKS.map((link) => {
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`text-sm px-3 py-1.5 rounded-md transition-colors ${
                active
                  ? "bg-muted text-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
