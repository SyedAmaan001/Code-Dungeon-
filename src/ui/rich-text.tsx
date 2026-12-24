/**
 * Renders lesson text ("Markdown-light": paragraphs separated by blank lines, `code` spans,
 * "- " and "1. " lists and ``` fenced code blocks) as React elements. No HTML from content is ever injected.
 */
import { Fragment } from "react";
import { CodeBlock } from "./code";

export type RichBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "code"; code: string }
  | { kind: "list"; ordered: boolean; start: number; items: string[] };

/** Split text without blank lines into list runs and the prose around them. */
function parseLines(text: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  for (const line of text.split("\n")) {
    const last = blocks.at(-1);
    const marker = /^(?:-|(\d{1,2})\.) +(.*)$/.exec(line);
    if (marker) {
      const ordered = marker[1] !== undefined;
      const item = marker[2]!;
      if (last?.kind === "list" && last.ordered === ordered) last.items.push(item);
      else blocks.push({ kind: "list", ordered, start: Number(marker[1] ?? 1), items: [item] });
    } else if (last?.kind === "list" && /^\s/.test(line)) {
      last.items.push(`${last.items.pop()!} ${line.trim()}`); // wrapped list item
    } else if (last?.kind === "paragraph") last.text += `\n${line}`;
    else blocks.push({ kind: "paragraph", text: line });
  }
  return blocks;
}

/** Split lesson text into paragraphs, lists and fenced code blocks (indentation preserved). */
export function parseRichText(text: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  // Alternates prose, fence body, prose, fence body, … (capture group = fence body).
  const parts = text.split(/^```[^\n]*\n([\s\S]*?)\n[ \t]*```[ \t]*$/m);
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      blocks.push({ kind: "code", code: part.replace(/\s+$/, "") });
      return;
    }
    for (const p of part.split(/\n\s*\n/)) {
      const trimmed = p.trim();
      if (trimmed) blocks.push(...parseLines(trimmed));
    }
  });
  return blocks;
}

export function InlineText({ text }: { text: string }) {
  const parts = text.split(/(`[^`\n]+`)/g);
  return (
    <>
      {parts.map((part, i) =>
        part.length > 2 && part.startsWith("`") && part.endsWith("`") ? (
          <code key={i}>{part.slice(1, -1)}</code>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export function RichText({ text }: { text: string }) {
  return (
    <>
      {parseRichText(text).map((block, i) => {
        if (block.kind === "code") return <CodeBlock key={i} code={block.code} />;
        if (block.kind === "paragraph")
          return (
            <p key={i}>
              <InlineText text={block.text} />
            </p>
          );
        const items = block.items.map((item, j) => (
          <li key={j}>
            <InlineText text={item} />
          </li>
        ));
        return block.ordered ? (
          <ol key={i} className="prose-list" start={block.start}>
            {items}
          </ol>
        ) : (
          <ul key={i} className="prose-list">
            {items}
          </ul>
        );
      })}
    </>
  );
}
