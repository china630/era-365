import type { ReactNode } from "react";

type Block =
  | { type: "h1" | "h2" | "h3"; text: string }
  | { type: "hr" }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] };

function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    if (/^---\s*$/.test(line)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const type = level === 1 ? "h1" : level === 2 ? "h2" : "h3";
      blocks.push({ type, text: heading[2] });
      i += 1;
      continue;
    }
    if (/^-\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^-\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^-\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    const paragraphLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i];
      if (!current.trim()) break;
      if (
        /^---\s*$/.test(current) ||
        /^#{1,3}\s+/.test(current) ||
        /^-\s+/.test(current) ||
        /^\d+\.\s+/.test(current)
      ) {
        break;
      }
      paragraphLines.push(current);
      i += 1;
    }
    blocks.push({ type: "p", text: paragraphLines.join(" ") });
  }

  return blocks;
}

function isSafeHref(href: string): boolean {
  return /^(https?:\/\/|mailto:)/i.test(href);
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIndex = 0;

  const pushPlain = (plain: string) => {
    if (!plain) return;
    nodes.push(plain);
  };

  while ((match = pattern.exec(text)) !== null) {
    pushPlain(text.slice(lastIndex, match.index));
    const token = match[1];
    const key = `${keyPrefix}-${partIndex}`;
    partIndex += 1;

    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold text-[#34495E]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-[#F4F6F8] px-1 py-0.5 font-mono text-[0.75rem] text-[#34495E]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const label = linkMatch[1];
        const href = linkMatch[2];
        if (isSafeHref(href)) {
          nodes.push(
            <a
              key={key}
              href={href}
              className="font-medium text-[#2980B9] no-underline hover:underline"
            >
              {label}
            </a>,
          );
        } else {
          nodes.push(label);
        }
      } else {
        nodes.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }

  pushPlain(text.slice(lastIndex));
  return nodes;
}

const headingClass: Record<"h1" | "h2" | "h3", string> = {
  h1: "m-0 text-2xl font-semibold text-[#34495E]",
  h2: "m-0 mt-8 text-xl font-semibold text-[#34495E]",
  h3: "m-0 mt-6 text-lg font-semibold text-[#34495E]",
};

export function LegalMarkdown({ markdown }: { markdown: string }) {
  const blocks = parseBlocks(markdown);

  return (
    <article className="max-w-3xl text-[0.8125rem] leading-relaxed text-[#5A6A75]">
      {blocks.map((block, index) => {
        const key = `block-${index}`;
        if (block.type === "hr") {
          return <hr key={key} className="my-8 border-[#E8ECF0]" />;
        }
        if (block.type === "h1" || block.type === "h2" || block.type === "h3") {
          const Tag = block.type;
          return (
            <Tag key={key} className={headingClass[block.type]}>
              {renderInline(block.text, key)}
            </Tag>
          );
        }
        if (block.type === "ul") {
          return (
            <ul key={key} className="my-3 list-disc space-y-2 pl-5">
              {block.items.map((item, itemIndex) => (
                <li key={`${key}-li-${itemIndex}`}>
                  {renderInline(item, `${key}-li-${itemIndex}`)}
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={key} className="my-3 list-decimal space-y-2 pl-5">
              {block.items.map((item, itemIndex) => (
                <li key={`${key}-li-${itemIndex}`}>
                  {renderInline(item, `${key}-li-${itemIndex}`)}
                </li>
              ))}
            </ol>
          );
        }
        return (
          <p key={key} className="my-3 text-[#5A6A75]">
            {renderInline(block.text, key)}
          </p>
        );
      })}
    </article>
  );
}