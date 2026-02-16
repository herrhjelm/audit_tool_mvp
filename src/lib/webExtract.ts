import { JSDOM } from "jsdom";
import { Readability } from "@mozilla/readability";

export async function fetchReadableText(url: string): Promise<{ title: string; text: string }> {
  const res = await fetch(url, {
    redirect: "follow",
    headers: {
      "user-agent": "CategoryAuditMVP/0.1 (internal tool)",
      "accept": "text/html,application/xhtml+xml"
    }
  });
  const html = await res.text();
  const dom = new JSDOM(html, { url });
  const reader = new Readability(dom.window.document);
  const article = reader.parse();

  const title = article?.title || dom.window.document.title || url;
  const text = (article?.textContent || dom.window.document.body?.textContent || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 12000); // keep small for MVP

  return { title, text };
}
