import { mdInline } from "@/lib/md-inline";

type FaqItem = { question: string; answer: string };

/** The site's one FAQ pattern: the same details/summary list on every page,
 * so a visitor finds the same shape everywhere. Copy comes from the page's
 * approved faq array, in its order. */
export function FaqBlock({ faq, title }: { faq?: FaqItem[]; title?: string }) {
  if (!faq || faq.length === 0) return null;
  return (
    <section className="faq-block">
      {title ? <h2>{title}</h2> : null}
      {faq.map((q) => (
        <details key={q.question}>
          <summary>{q.question}</summary>
          <p>{mdInline(q.answer)}</p>
        </details>
      ))}
    </section>
  );
}
