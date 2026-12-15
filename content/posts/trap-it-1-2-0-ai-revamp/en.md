---
title: "Reworking Trap It's look and gameplay with Claude and ChatGPT: version 1.2.0"
summary: "A year ago I wrote Trap It myself and released it. This time I rebuilt its look and gameplay together with AI: a papercraft style, spin and curve, field items. Here is what the AI did and what I did."
links:
  - { label: "Google Play", href: "https://play.google.com/store/apps/details?id=com.raindowstudio.trapit" }
  - { label: "YouTube trailer", href: "https://www.youtube.com/watch?v=yFpE1BudQEs" }
gearLabel: "Made with"
gear:
  - { icon: ai, name: "Claude Code", note: "docs · code · tests · asset scripts" }
  - { icon: ai, name: "ChatGPT image generation", note: "direction boards · illustrations" }
  - { icon: edit, name: "Unity 6 + MCP", note: "editor link · screenshot checks" }
  - { icon: edit, name: "Python", note: "asset generator · pixel diff" }
facts:
  - { label: Date, value: "December 2026" }
  - { label: Project, value: "Trap It 1.2.0 (Android)" }
  - { label: Role, value: "direction · picks · device testing · release" }
  - { label: Languages, value: "8 in-game languages" }
---

## What changed

:::split
[Trap It](/blog/trap-it) is a casual arcade game I made alone and released on Google Play a year ago: you turn the fences so the ball cannot escape. Back then I wrote the code myself, and the art and sound were purchased assets. This was before building a game's code with AI at scale; I only used ChatGPT now and then, to write small pieces of code that weren't worth designing by hand, or to suggest ways to optimize my code.

Version 1.2.0 went live on December 16, and almost all of the look and the gameplay is new.

- **Look**: every screen, the backgrounds, the ball and the fences were redrawn in a papercraft style.
- **Gameplay**: flick the fence right as the ball hits it and the ball spins and curves. Eleven field items appear inside the ring, and there are 7 skills and a Frenzy mode.
- **Also**: a new app icon, new store screenshots and videos, and 4 more in-game languages (Traditional Chinese, German, French, Spanish).

![Left: the old home screen, a white ball on a cloud background. Right: the 1.2.0 home screen, a papercraft ring with a red ball and 2,480 coins](home-cutout-en "Left: the old home screen (1.1.50) · Right: the 1.2.0 home screen")
:::

This work was done on top of the code I originally wrote, together with Claude Code and ChatGPT's image generation. The AI did not make the game from scratch. I had tried a change or two before as experiments, but the real rework with AI took about two weeks. I picked the style direction on December 5, shipped the papercraft UI first on the 10th, started on the gameplay on the 13th, and released 1.2.0 on the 16th.

<!-- TODO(대안): one or two sentences on why you decided to rebuild the game after a year -->

:::gallery{.shots}
![A spinning ball curving across the ring](shot-en-1 "Spin and curve")
![The field item list and a run](shot-en-2 "11 field items")
![The skill card screen](shot-en-3 "Skill cards")
![A run with Frenzy x2 active](shot-en-4 "Combo and Frenzy")
![Several papercraft backgrounds](shot-en-5 "Papercraft backgrounds")
![The screen for choosing balls, fences and backgrounds](shot-en-6 "Collection")
:::

## The look: the earlier tries did not work

I had already tried a new look once or twice as an experiment, in October and November. It did not work.

Back then the method was: get a good-looking full-screen picture from the AI, ask it to redraw each button, panel and icon "like this one", then assemble everything in Unity. The assembled screen never matched the design. There were three reasons.

1. The AI drifts every time it redraws. Proportions, corners and materials change.
2. You cannot cut clean layers out of a flattened picture. Whatever the ball or the text covers is gone.
3. Inside Unity, 9-slicing, shadow components, fonts and layout scripts each change the look.

## This time: three rules

On December 5 I started over. First, ChatGPT made 11 style direction boards. Each board shows the home, shop and gameplay screens side by side, with a palette, buttons, the ball and a fence segment below. I picked papercraft.

![Eleven style direction boards made with ChatGPT; the red frame marks the one I picked](boards-all "11 direction boards. The red frame is the papercraft board I picked")

From there, Claude worked by three rules.

:::steps
1. **Define the style with numbers** A script measured the colours, the paper texture, three shadow levels and the corner radii on the chosen board, and they went into one file. An asset that matches these numbers is in the style.
2. **Scripts draw shapes, the AI draws only illustrations** Buttons, panels, cards and tabs are rendered by a Python generator from the numbers, and the result is the same on every run. Mountains, clouds and trees also came out more stable from the generator. ChatGPT was used only for complex illustrations such as ability icons and bundle art.
3. **Build the design from the final assets** The screen draft I approve is assembled from the same PNG files that go into Unity. After integration, the Unity screenshot is compared with the draft pixel by pixel, so any difference shows at once.
:::

:::split{.flip}
Before touching Unity, we checked one thing: can the numbers and the generator alone reproduce ChatGPT's board? In the picture below, the top row is the ChatGPT board and the bottom row is the generator.

![Top row: the ChatGPT board. Bottom row: the same screens rebuilt by the generator](round0-compare "Top: ChatGPT board · Bottom: rebuilt by the Python generator")

Only after this check passed did we change the screens, one at a time. Each screen followed the same order: assemble the draft → I approve → integrate into Unity → take a real screenshot → pixel diff → I look again.
:::

## Gameplay: making the ball spin

Before, you could only turn the fences to block the ball, and the ball got faster over time. In 1.2.0 the rules are:

- Flick the fence right as the ball hits it, and the ball picks up spin and curves.
- The ball speed stays the same for the whole run. The difficulty comes from the items that appear in the ring.
- You grab the good items (Coin, Slow, Charge, Path, Patch) and curve around the bad ones (Rock, Swirl, Scissors, Boost).
- Combos charge your skill, a double tap uses it, and a long combo starts a Frenzy with double score.

The process went like this. Claude wrote a document that laid out the ideas and asked me about each thing I had to decide. Then it built a small prototype that runs in a phone browser, and I tried it with my finger to choose how the spin should feel. Only when the feel was settled did it write the design document and implement it in Unity.

The biggest technical change is that the ball no longer moves by the physics engine. It now advances in steps of 1/240 of a second by its own calculation. The real game, the tutorial and the path preview all use the same formula, so the ball flies the way the preview shows. As of December 13 there were 335 editor tests.

<!-- TODO(대안): how the prototype felt in your hand, and what made you decide to add spin -->

## A new icon as well

The old icon did not stand out in the store, and we measured it: the beige background had a contrast of only 1.47 : 1 against white, and the red ball, the main character, covered 4% of the picture.

:::split
Claude looked at similar games in the store and drew 8 candidates by script. I picked number 8. An experiment is now running on Google Play that compares the new icon, another candidate and the old icon.

![Left: the old icon. Right: the new icon](icon-before-after "Left: old icon · Right: new icon")
:::

![Eight icon candidates and how they look at small sizes](icon-candidates "The 8 candidates, also checked at small sizes and on a dark background")

## Two weeks with AI, in one picture

First, to be clear about before and after: the original game was code I wrote myself (with occasional ChatGPT help on small snippets and optimization ideas) plus purchased art and sound assets. 1.2.0 rebuilt the look and the gameplay on that code, together with AI. Here is how the two weeks fit together.

:::flow[How the two weeks worked]{ai="AI tools" tool="Other tools"}
- 🧭 **Me** set the direction · pick from numbered candidates · play on my phone · make the music in Suno · press Publish
- 🤖 **5 Claude Code sessions** Core · Ideation · QA · Marketing · this website. They message each other and share the Unity editor through MCP. `ai:Claude Code` `MCP for Unity`

1. 💡 **Plan** idea documents, questions for me, a phone-browser prototype `ai:Claude Code` `HTML prototype`
2. 🎨 **Look** 11 direction boards → style as numbers → generated assets → pixel diff `ai:ChatGPT images` `ai:Codex CLI` `Python · Pillow`
3. 🎮 **Gameplay** spin and curve, field items, skills; 335 editor tests `ai:Claude Code` `Unity 6` `HybridCLR`
4. 🎶 **Sound** generate, pick and level new sound effects; trailer music `ai:ElevenLabs` `ai:Suno` `ffmpeg`
5. 🎬 **Video · store** a trailer recorded from the game, screenshots, store text in 16 languages `Python · Pillow` `ffmpeg` `StoreUploader (MCP)` `ai:Claude in Chrome`
6. 🚀 **Ship · run** hot-update content, ads, the privacy policy pages `Google Play Console` `Cloudflare R2` `AdMob` `Netlify`
:::

There is only one Unity editor, so there was a rule: while one session is in Play mode, the others do not touch code. In numbers:

- **About two weeks**: direction picked on December 5, released on the 16th
- **11 boards, 8 icon candidates**: the picking is always mine
- **5 sessions**: open at the same time, each with its own job
- **335 tests**: editor tests as of December 13
- **Languages**: 8 in the game, 16 for the store text

:::note[In one line]
I decide what and why; the AI handles how. The AI checks the result first, and I do the final check.
:::

:::fine
※ I wrote the original game's code myself (with occasional ChatGPT help on small snippets and optimization ideas), and its art and sound were purchased assets. In 1.2.0, the direction boards and some illustrations were made with ChatGPT's image generation. Shapes such as buttons and panels, and the icon candidates, were drawn by scripts that Claude wrote. The store screenshots are real game screens.
:::
