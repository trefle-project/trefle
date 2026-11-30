"use client";

import { useEffect } from "react";

/**
 * 024-blog (research R8) — click to load. An article's embedded players are
 * stored as `<figure class="trefle-embed" data-src>` holding a plain link
 * (what a visitor without JavaScript gets). This adds a « Play » button to
 * each; the provider's player — and its cookies — only load on that click.
 * The address in `data-src` was built by Trefle from a known provider
 * (`embedFromUrl`), and is checked again here before use.
 */
const ALLOWED = /^https:\/\/(www\.youtube-nocookie\.com\/embed\/|player\.vimeo\.com\/video\/|www\.dailymotion\.com\/embed\/video\/|w\.soundcloud\.com\/player\/)/;
const NAMES: Record<string, string> = { youtube: "YouTube", vimeo: "Vimeo", dailymotion: "Dailymotion", soundcloud: "SoundCloud" };

export function EmbedLoader({ play, note }: { play: string; note: string }) {
  useEffect(() => {
    for (const fig of Array.from(document.querySelectorAll<HTMLElement>("figure.trefle-embed:not([data-ready])"))) {
      const src = fig.dataset.src ?? "";
      if (!ALLOWED.test(src)) continue;
      fig.dataset.ready = "";
      const provider = NAMES[fig.dataset.provider ?? ""] ?? "";
      const link = fig.querySelector("a");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "trefle-embed-play";
      button.textContent = play.replace("{provider}", provider);
      const small = document.createElement("small");
      small.textContent = note.replace("{provider}", provider);
      button.addEventListener("click", () => {
        const frame = document.createElement("iframe");
        frame.src = `${src}${src.includes("?") ? "&" : "?"}autoplay=1`;
        frame.title = link?.textContent ?? provider;
        frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
        frame.allowFullscreen = true;
        frame.loading = "lazy";
        frame.className = fig.dataset.provider === "soundcloud" ? "trefle-embed-frame trefle-embed-audio" : "trefle-embed-frame";
        button.replaceWith(frame);
        small.remove();
        frame.focus();
      });
      fig.prepend(button, small);
    }
  }, [play, note]);
  return null;
}
