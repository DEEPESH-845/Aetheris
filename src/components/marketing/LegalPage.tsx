import { PageReveal } from "./PageReveal";

export function LegalPage({ title, intro, sections }: { title: string; intro: string; sections: { heading: string; body: React.ReactNode }[] }) {
  return (
    <PageReveal>
      <article className="mx-auto max-w-[1200px] px-6 pt-20 pb-[clamp(4rem,8vw,7rem)]">
        <h1 data-reveal-title className="text-display text-[clamp(2.25rem,4.4vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.02em] text-ink">
          {title}
        </h1>
        <p data-reveal className="mt-6 max-w-[60ch] text-[17px] leading-relaxed text-ink-muted">{intro}</p>
        <p data-reveal className="mt-3 text-sm text-ink-subtle">Last updated 28 December 2026</p>
        <div className="mt-12 flex max-w-[68ch] flex-col gap-10">
          {sections.map((s) => (
            <section key={s.heading} className="border-t pt-6">
              <h2 className="text-lg font-medium text-ink">{s.heading}</h2>
              <div className="mt-3 flex flex-col gap-3 text-base leading-relaxed text-ink-muted [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4">{s.body}</div>
            </section>
          ))}
        </div>
      </article>
    </PageReveal>
  );
}
