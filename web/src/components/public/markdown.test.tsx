import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Markdown } from "@/components/public/markdown";

describe("Markdown", () => {
  it("renders GFM tables and inline formatting", () => {
    const html = renderToStaticMarkup(
      <Markdown>{"## Day 1\n\n| Time | Unit |\n|---|---|\n| 1h | **Basics** |"}</Markdown>,
    );
    expect(html).toContain("<table");
    expect(html).toContain("<strong");
    expect(html).toContain("Day 1");
  });

  it("renders lists", () => {
    const html = renderToStaticMarkup(<Markdown>{"- one\n- two"}</Markdown>);
    expect(html).toContain("<ul");
    expect(html).toContain("<li");
  });

  it("does not render raw HTML from model output", () => {
    const html = renderToStaticMarkup(<Markdown>{"<script>alert(1)</script>"}</Markdown>);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
