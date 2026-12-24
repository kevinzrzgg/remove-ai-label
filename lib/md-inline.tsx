import type { ReactNode } from "react";

/** Render the approved copy's [label](href) links inline. Shared by every
 * page component: the copy is approved, so the renderer never rewrites a
 * sentence — it only turns the markdown links into anchors. */
export function mdInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let key = 0;
  // The approved copy's **bold** runs: each one is a fragment of inline
  // content, whose own [label](href) links render inside it.
  const boldRe = /\*\*([^*]+)\*\*/g;
  const renderChunk = (chunk: string): ReactNode[] => {
    const nodes: ReactNode[] = [];
    const re = /\[([^\]]+)\]\(([^)]+)\)/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(chunk)) !== null) {
      if (m.index > last) nodes.push(chunk.slice(last, m.index));
      nodes.push(
        <a key={key++} href={m[2] ?? "#"}>
          {m[1] ?? ""}
        </a>,
      );
      last = m.index + m[0].length;
    }
    if (last < chunk.length) nodes.push(chunk.slice(last));
    return nodes;
  };
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = boldRe.exec(text)) !== null) {
    if (m.index > last) parts.push(...renderChunk(text.slice(last, m.index)));
    parts.push(<strong key={key++}>{renderChunk(m[1] ?? "")}</strong>);
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(...renderChunk(text.slice(last)));
  return parts;
}
