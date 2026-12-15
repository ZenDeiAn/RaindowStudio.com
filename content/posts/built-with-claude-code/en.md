---
title: "I Rebuilt This Website with Claude Code"
summary: "After rescuing my domain, I turned the old studio landing page into a personal blog. Here's how Claude Code and I split the work."
---

Not long ago, the raindowstudio.com domain lapsed — all the way into the registrar's redemption period. Once I'd managed to get it back, I figured I might as well turn the old studio landing page into my personal blog. Hosting stayed the same: Netlify, free plan.

The old site was a React app generated in Google AI Studio. It loaded Tailwind from a CDN, and every URL started with a `#/` hash. This time I rebuilt it from scratch with Claude Code.

<!-- TODO(대안): how it felt to almost lose the domain, and what made you decide on a blog -->

## Then I learned, now I delegate

This isn't the first time I've rebuilt this site.

- **Autumn 2024, Astro**: I started from the AstroWind theme and learned as I went, asking AI one step at a time. I edited the code by hand myself: the hero section's buttons, the multi-language pages, the blog list. Back then the AI was my teacher, and I was the one writing the code.
- **December 2025, Google AI Studio**: the React app mentioned above.
- **December 2026, Claude Code**: the site you're looking at now.

This time I didn't write a single line of code myself. AI has come so far in the meantime that it builds things much, much better than I could with my half-learned skills. My job has changed to deciding what to build, then looking at the results and choosing.

## How the conversation went

1. **Brainstorm** → a requirements document. Claude built several visual design previews, and I picked the "Neon" style with a "Bento" grid.
2. **Design** → an architecture document.
3. **Implement.**
4. **Review** → I check a Netlify draft preview link first; nothing goes to production until I say OK.

Along the way, Claude asked me about the decisions that were mine to make: the display name, which photos to use, which languages, no comments section, and nothing that costs money.

## What's inside

- **Vite + React 19 + TypeScript + Tailwind v4**
- Posts written in Markdown (code highlighting, galleries, callouts)
- A photo pipeline that makes small WebP sizes with blurred placeholders — and never reads GPS location
- Korean / English / Chinese UI that follows your system language and falls back to Korean
- Site search that works for Korean and Chinese, even without spaces
- RSS feeds per language, and share previews for every page
- The latest Storyforge video, pulled in automatically by a free daily rebuild
- Optional, privacy-friendly analytics (GoatCounter)

## Parallel agents

This was the fun part. While the main session built the pages, three sub-agents built 9 browser tools side by side: a focus timer with rain/noise sounds, a to-do list, notes, a golden-hour calculator, a photo palette extractor, an EXIF viewer & cleaner, an Instagram caption helper, a decision wheel, and a neon QR code generator. Add a world clock and that's 10 tools at [/widgets](/widgets). 126 unit tests, too.

<!-- TODO(대안): what it was like watching the agents work at the same time; which tool you use most -->

## What the AI did, what I did

I set the direction, the style, the content and the privacy rules, and I gave the final approval. Claude wrote the code and tests, verified its own work, and explained the trade-offs. When I wanted animated emoji, for example, it compared a few free libraries — licenses included — before choosing Microsoft's MIT-licensed Fluent Emoji.

:::note[In one line]
I decided the "what" and the "why"; Claude handled the "how" and checked the results itself.
:::

## Mistakes it caught

Claude checked its work by taking headless-browser screenshots, and it caught some real bugs:

- The labels on the left half of the decision wheel were upside down.
- The Trap It post was showing its banner twice.
- The site's URLs were bouncing through a trailing-slash (`/`) redirect.

## Closing

It's not just code. These days AI is a collaborator across most of my work. MCP connects Claude to tools like the Unity editor, Seedance helps me generate scenes for my wuxia series 阙中人 (Que Zhong Ren) on Storyforge, and AI helps with game art assets too.

<!-- TODO(대안): a sentence or two of your own closing thoughts (how working with AI felt, what's next) -->
