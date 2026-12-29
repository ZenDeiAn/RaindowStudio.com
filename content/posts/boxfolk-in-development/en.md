---
title: "In development: Boxfolk"
summary: "Open a suitcase and there's a tiny stage inside. Place and merge cards on the board, and the hero does the fighting. A first look at the portrait pixel game I'm making now."
gearLabel: "Made with"
gear:
  - { icon: edit, name: "Unity 6", note: "Android · portrait" }
  - { icon: ai, name: "Claude Code", note: "code · pixel art · text · tests" }
  - { icon: ai, name: "ChatGPT", note: "reference images · some code" }
facts:
  - { label: Status, value: "In development (internal testing)" }
  - { label: Platform, value: "Android" }
  - { label: Genre, value: "Card merging · auto battle" }
  - { label: Languages, value: "KO · EN · JA · ZH (Simplified/Traditional)" }
---

## A suitcase that opens into a stage

:::split
**Boxfolk** (상자 속 용사 in Korean, "the hero in the box") is an Android game I'm working on. Open an old suitcase, and the lid becomes a small stage while the bottom becomes a board for your cards.

You place cards on the board, merge the matching ones and press the battle button. From there the hero on the stage fights without your help. It's a portrait game, and I'm building it to be played with one hand.

It isn't out yet. Right now I'm running internal test builds on my own phone.

![Gameplay: cards are dragged and merged, a light sweeps the board, the hero strikes with a special move, a reward is picked and the hero moves on across the map](/video/boxfolk-in-development/play.gif "Gameplay (12 s)")
:::

## How a round goes

:::steps
1. **Place** Drag the cards you're dealt onto empty cells. Each card takes up its own shape.
2. **Merge** Stack two matching cards to get a stronger one. Filling a whole row gives a bonus too.
3. **Let the light pass** Press battle and a light sweeps the board. The cards it touches switch on one after another, and the coming attack grows.
4. **Pick** Win, choose one of three cards, and move on to the next fight.
:::

Once the fight starts there is nothing to press. All the thinking happens before that, in where you put the cards: the same cards give a different result in different spots.

## A look at the screens

:::gallery{.shots}
![Home screen with a harbor inside the suitcase](shot-en-home "Home")
![Adventure map made of hexagons](shot-en-map "Adventure map")
![Cards on the board before a fight](shot-en-battle "Getting ready to fight")
![The screen after clearing a stage](shot-en-clear "Stage clear")
![The fighter, the archer and the witch on the recruit screen](shot-ko-heroes "Recruiting heroes")
![The codex that collects the monsters you meet](shot-en-codex "Monster codex")
:::

## Six heroes

I'm preparing six heroes: a fighter, a smith, an archer, a witch, a guard and a magician. The picture at the top shows the archer, the fighter and the witch. The fighter's animations were finished first, and I'm now bringing the other five up to the same level.

## Started in 2024, restarted this month

I first created this project in November 2024. It was a 3D game then, and it had been sitting still since the spring of 2025. This December I switched to pixel art and began building it again from scratch in Unity 6.

## Made with AI again

I'm working the same way as on [Trap It 1.2.0](/blog/trap-it-1-2-0-ai-revamp). Claude does most of the code, the pixel art and the text; ChatGPT provides reference images and has helped with some of the code. I set the direction, then go through the art and the animations one by one and either pick them or send them back.

## Where it is now

- **Running on a phone**: playing through stages, placing and merging cards, auto battle, win and lose results
- **Being polished**: the animations of the other five heroes, screen layouts
- **Not decided yet**: a release date

:::note[Please note]
Every screen here is from a work in progress and may look different at release. The name could still change before launch too. I'll keep posting here as it moves along.
:::

:::fine
※ The gameplay clip and the screenshots come from development builds of December 28–29, 2026, running on a PC. The clip joins short cuts of a battle and of the map, and the recruiting picture (Korean version) joins just the portrait part of three screens. The picture at the top puts together character art used in the game; the character art was made with AI.
:::
