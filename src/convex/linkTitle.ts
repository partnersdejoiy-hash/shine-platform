"use node";

import { getAuthUserId } from "@convex-dev/auth/server";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { action } from "./_generated/server";
import { v } from "convex/values";

/** True when every address of this host is on the public internet: never fetch from inside our own network. */
async function publicHost(host: string): Promise<boolean> {
  try {
    const found = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    return found.length > 0 && found.every(({ address: a }) => {
      if (a.includes(":")) return !/^(::1?$|f[cd]|fe[89ab]|::ffff:)/i.test(a); // loopback, private, link-local, mapped IPv4
      const [x, y] = a.split(".").map(Number);
      return !(x === 0 || x === 10 || x === 127 || x >= 224 || (x === 100 && y >= 64 && y < 128) || (x === 169 && y === 254) ||
        (x === 172 && y >= 16 && y < 32) || (x === 192 && y === 168));
    });
  } catch {
    return false;
  }
}

const TITLE =
  /<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']{1,300})|<meta[^>]+content=["']([^"']{1,300})["'][^>]*property=["']og:title|<title[^>]*>([^<]{1,300})<\/title>/i;
const decodeEntities = (s: string) =>
  s.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " })[e as string] ?? "");

/** A web page's own name (og:title, else <title>) for a link sent in chat, or "". Public http(s) only, small read, short wait. */
export const title = action({
  args: { url: v.string() },
  handler: async (ctx, { url }): Promise<string> => {
    if (!(await getAuthUserId(ctx)) || url.length > 2000) return "";
    let next = url;
    for (let hop = 0; hop < 4; hop++) {
      let u: URL;
      try { u = new URL(next); } catch { return ""; }
      if (!/^https?:$/.test(u.protocol) || u.username || !(await publicHost(u.hostname.replace(/^\[|\]$/g, "")))) return "";
      const res = await fetch(u, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (Shine link names)", Accept: "text/html" }, signal: AbortSignal.timeout(5000) }).catch(() => null);
      if (!res) return "";
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) { next = new URL(res.headers.get("location")!, u).href; continue; }
      if (!res.ok || !/html/i.test(res.headers.get("content-type") ?? "text/html") || !res.body) return "";
      // read only the head of the page
      const reader = res.body.getReader(); let html = ""; const dec = new TextDecoder();
      while (html.length < 262144) { const { done, value } = await reader.read(); if (done) break; html += dec.decode(value, { stream: true }); if (/<\/head>/i.test(html)) break; }
      reader.cancel().catch(() => {});
      const m = html.match(TITLE);
      const t = m ? decodeEntities((m[1] ?? m[2] ?? m[3]).replace(/\s+/g, " ").trim()) : "";
      return t.length > 60 ? t.split(/\s[|–—-]\s/)[0].slice(0, 60) : t;
    }
    return "";
  },
});
