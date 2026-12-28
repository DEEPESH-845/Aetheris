import Link from "next/link";
import { BrandMark } from "@/components/shared/BrandMark";
import { CONTACT_URL, GITHUB_URL } from "@/lib/site";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "How it works", href: "/architecture" },
      { label: "Capabilities", href: "/#capabilities" },
      { label: "Sandbox", href: "/sandbox" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Source on GitHub", href: GITHUB_URL, external: true },
      { label: "Contact", href: CONTACT_URL, external: true },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t bg-bg">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-6 py-14 md:grid-cols-[1.5fr_1fr_1fr]">
        <div className="flex flex-col gap-3">
          <BrandMark size={22} />
          <p className="max-w-xs text-sm text-ink-muted">
            Decoy servers that tell you when someone is inside your network.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title} className="flex flex-col gap-2">
            <p className="text-sm font-medium text-ink">{col.title}</p>
            {col.links.map((l) =>
              "external" in l && l.external ? (
                <a key={l.href} href={l.href} className="link-draw w-fit text-sm text-ink-muted hover:text-ink" rel="noreferrer" target="_blank">
                  {l.label}
                </a>
              ) : (
                <Link key={l.href} href={l.href} className="link-draw w-fit text-sm text-ink-muted hover:text-ink">
                  {l.label}
                </Link>
              ),
            )}
          </nav>
        ))}
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-6 py-5 text-xs text-ink-subtle">
          <span>&copy; {new Date().getFullYear()} Aetheris. All rights reserved.</span>
          <span className="flex gap-4">
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
