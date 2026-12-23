import type { ReactNode } from "react";

/** Render the approved copy's [label](href) links inline. Shared by every
 * page component: the copy is approved, so the renderer never rewrites a
 * sentence — it only turns the markdown links into anchors. */
export function mdInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  let key = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const label = m[1] ?? "";
    const href = m[2] ?? "#";
    parts.push(
      <a key={key++} href={href}>
        {label}
      </a>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
