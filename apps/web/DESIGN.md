---
name: FitnessFlare
description: The household's own food and fitness tracker, in the familiar food-tracker layout, finished to the standard of Apple Health.
colors:
  ink: "#111827"
  ink-secondary: "#545a68"
  ground: "#f2f2f7"
  surface: "#ffffff"
  surface-sunk: "#f2f2f7"
  rule: "#e5e5ea"
  rule-strong: "#8a8a90"
  accent: "#0a7570"
  accent-press: "#065e59"
  on-accent: "#ffffff"
  accent-tint: "#dcf1ef"
  protein: "#c2417a"
  carbs: "#2f6fd6"
  fat: "#b7791f"
  warn: "#a84b14"
  danger: "#c2362c"
  danger-press: "#a12c24"
  on-danger: "#ffffff"
  focus: "#0a64d6"
  notice: "#fff1cc"
  on-notice: "#111827"
  skeleton: "#e5e5ea"
  scrim: "rgb(17 24 39 / 0.4)"
  ink-dark: "#f2f2f7"
  ink-secondary-dark: "#a1a1aa"
  ground-dark: "#000000"
  surface-dark: "#1c1c1e"
  surface-sunk-dark: "#2c2c2e"
  rule-dark: "#2c2c2e"
  rule-strong-dark: "#8e8e93"
  accent-dark: "#3cc6bd"
  accent-press-dark: "#2fb0a8"
  on-accent-dark: "#04201f"
  accent-tint-dark: "#123a38"
  protein-dark: "#f07aa8"
  carbs-dark: "#7aa7f5"
  fat-dark: "#e8b45b"
  warn-dark: "#f0a46b"
  danger-dark: "#ff6961"
  danger-press-dark: "#ff847d"
  on-danger-dark: "#1f0705"
  focus-dark: "#6fb2ff"
  notice-dark: "#3d3214"
  on-notice-dark: "#fff1cc"
  skeleton-dark: "#2c2c2e"
  scrim-dark: "rgb(0 0 0 / 0.6)"
typography:
  large:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Helvetica Neue\", sans-serif"
    fontSize: "2rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title1:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Helvetica Neue\", sans-serif"
    fontSize: "1.6471rem"
    fontWeight: 800
    lineHeight: 1
  title2:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Helvetica Neue\", sans-serif"
    fontSize: "1.2941rem"
    lineHeight: 1.2
  title3:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Helvetica Neue\", sans-serif"
    fontSize: "1.1765rem"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Helvetica Neue\", sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.35
    fontFeature: "\"tnum\""
  subhead:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Helvetica Neue\", sans-serif"
    fontSize: "0.8824rem"
    lineHeight: 1.35
  footnote:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Helvetica Neue\", sans-serif"
    fontSize: "0.7647rem"
    lineHeight: 1.35
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", system-ui, \"Helvetica Neue\", sans-serif"
    fontSize: "0.7059rem"
    fontWeight: 600
    lineHeight: 1.35
rounded:
  sm: "8px"
  md: "14px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  "10": "40px"
  touch: "44px"
  tab-bar: "calc(56px + env(safe-area-inset-bottom))"
components:
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.sm}"
    height: "{spacing.touch}"
  button-primary-press:
    backgroundColor: "{colors.accent-press}"
    textColor: "{colors.on-accent}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-danger}"
    rounded: "{rounded.sm}"
    height: "{spacing.touch}"
  button-danger-press:
    backgroundColor: "{colors.danger-press}"
    textColor: "{colors.on-danger}"
  tab-bar:
    backgroundColor: "{colors.surface}"
    height: "{spacing.tab-bar}"
  tab:
    textColor: "{colors.ink-secondary}"
    typography: "{typography.caption}"
  tab-current:
    textColor: "{colors.accent}"
    typography: "{typography.caption}"
  tab-log:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.pill}"
  energy-ring-track:
    backgroundColor: "{colors.accent-tint}"
  energy-ring-value:
    backgroundColor: "{colors.accent}"
  macro-bar-track:
    backgroundColor: "{colors.rule}"
    rounded: "{rounded.pill}"
  profile-initial:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.pill}"
  notice:
    backgroundColor: "{colors.notice}"
    textColor: "{colors.on-notice}"
---

# Design System: FitnessFlare

## Overview

**Creative North Star: "The Category Standard, Played Straight"**

FitnessFlare looks the way a food tracker on an iPhone is expected to look, and does it well. On 30 Nov 2026 the owner chose this direction (C in `docs/design/t0.10-directions/`) over two directions with a world of their own (A, the family calendar; B, the nutrition label). Convention is the commitment: grouped white cards on a light grey ground, one teal accent, a ring for the energy left, three colour-coded macro bars, meals as rounded cards, the iPhone's own type, and a tab bar along the bottom. Nothing is ironic and no quirk is smuggled in. It should sit beside Apple Health and Apple Fitness on the same phone without looking out of place, and their finish is the bar.

The app is used at a meal, on a phone, often one-handed. Today reads at a glance: what is left of the day, then what has been logged. Density is the density of iOS Settings and Health, not of a dashboard. Light is the phone at the table in daylight; dark is the same phone in the evening, designed for it rather than made by inverting light.

The system rejects what PRODUCT.md rules out: aggressive dark-neon styling, flames and hype, and a wall of charts and tiles.

**Key Characteristics:**
- Grouped white cards (14 px corners) on a light grey ground; in dark, grey cards on black.
- One accent, teal, for the ring, the Log button, links and the current tab.
- Protein, carbs and fat each have one colour, used for that nutrient everywhere.
- The iPhone's system font, sized from the member's text-size setting (Dynamic Type).
- Space, radii and touch targets in pixels; text in rem.
- A five-place tab bar (Today, Foods, Log, Goals, More) with Log as the round accent button.
- Tabular figures throughout, so numbers line up.

## Colors

A quiet neutral system in the manner of iOS, with one teal accent and three fixed macro colours. Every value is in `src/styles/tokens.css`; the light theme is on `:root`, the dark theme on `:root[data-theme="dark"]`. The frontmatter lists light values under the token's name and dark values with a `-dark` suffix.

### Primary
- **Household Teal** (accent): the one accent. The energy ring's arc, the Log button, links, the current tab, the add buttons on meal cards, the profile initial, the text caret and native control accents. Darkened in light so accent text passes 4.5 to 1 on the grey ground as well as on white.
- **Pressed Teal** (accent-press): the accent while pressed.
- **On Teal** (on-accent): text and icons on the accent; white in light, a near-black teal in dark.
- **Teal Wash** (accent-tint): the energy ring's track, and the text selection.

### Secondary: the macros
- **Protein Pink** (protein), **Carbs Blue** (carbs), **Fat Amber** (fat): the colour of that nutrient wherever it is drawn, starting with the macro bars on Today. In dark each is lifted but keeps its hue, so protein is always the pink one.

### Tertiary: the coach and the destructive
- **Coach's Amber** (warn): the coach's warning when a member is behind or over a goal. Used as text, never as a fill.
- **Stop Red** (danger, danger-press, on-danger): destructive actions only, and their pressed state.

### Neutral
- **Label Ink** (ink): primary text, the large title, the numbers that matter.
- **Secondary Ink** (ink-secondary): amounts, units, hints, row subtitles, the rest of the coach's line, unselected tabs, the date.
- **Grouped Ground** (ground): the page behind the cards. Light grey in light, black in dark.
- **Card White** (surface): cards, the tab bar. White in light, dark grey in dark.
- **Sunk Fill** (surface-sunk): a field or well set into a card. In light it matches the ground.
- **Hairline** (rule): the line between rows and above the tab bar; decorative, so it may be faint. Also the macro bar track.
- **Control Line** (rule-strong): the line around a control, which carries meaning and passes 3 to 1.
- **Focus Blue** (focus): the focus ring, and nothing else.
- **Notice** (notice, on-notice): a band that tells the member something about the app's state. Where it is used first is open for T0.11.
- **Skeleton** (skeleton): placeholder shapes while a screen loads.
- **Scrim**: what dims the page behind a sheet or dialog.

### Named Rules
**The One Accent Rule.** Teal is the only accent. There is no secondary brand colour; a second colour on screen is a macro, the coach's amber, danger, or focus, each with its own job.

**The Fixed Macro Rule.** Protein is always protein pink, carbs always carbs blue, fat always fat amber, on every screen and chart. These three colours mean nothing else.

**The Tested Pair Rule.** A text and background pairing is used only if `tokens.test.ts` checks it at 4.5 to 1 in both themes; a line, bar or ring that carries meaning only if it is checked at 3 to 1. A new pairing is added to the test before it is used.

**The Designed Dark Rule.** Dark is a theme of its own, selected by `data-theme="dark"` on the root element, never `prefers-color-scheme` in a component and never an inversion. The shell sets the attribute from the iPhone's own setting (T0.11), and the mock harness can force either theme.

## Typography

**Body Font:** the iPhone's system face (`-apple-system`, then BlinkMacSystemFont, SF Pro Text, system-ui, Helvetica Neue, sans-serif).
**Display Font:** the same face; there is one family.

**Character:** the face of iOS itself, so the app reads as part of the phone. Weight, size and the two ink colours do all the work.

The root size is the body size. On iOS it is the member's text-size setting (`font: -apple-system-body` on the root, Dynamic Type); elsewhere it is 17 px. Every step is one of Apple's text styles, written as a share of body in rem, so the whole scale follows the setting up to 200%. Figures are tabular everywhere.

### Hierarchy
Sizes are from the tokens, given at the default 17 px body. Weights come from the approved sketch, not from a token.
- **Large** (800, 34 px, 1.2, -0.02em): a screen's large title, such as "Today".
- **Title 1** (800, 28 px, 1): the number in the energy ring.
- **Title 2** (22 px): defined; no use is set yet.
- **Title 3** (700, 20 px, 1.2): section titles.
- **Body** (400, 17 px, 1.35): rows, buttons, fields. A food's name in a diary row.
- **Subhead** (15 px): secondary rows, the summary beside the ring, the coach's line.
- **Footnote** (13 px): units and small print, a row's portion ("60 g"), macro labels and amounts, "kcal left".
- **Caption** (600, 12 px): tab labels.

The sketch set meal card headings at 17 px bold, while the tokens name title 3 for section titles. Which one a meal card heading uses is open for T0.11.

### Named Rules
**The Dynamic Type Rule.** Text is sized in rem from the type tokens, so it follows the member's text-size setting. No font size in pixels in a component.

**The Tabular Rule.** Numbers are set in tabular figures so that columns of amounts line up.

## Layout

Mobile first, at 390 CSS pixels. Two columns are not a Phase 1 goal, and no breakpoint is defined.

A screen is a column of cards on the grouped ground. At the top, the large title on the left; on Today, the date with a previous and next chevron, and the profile initial, on the right. Below it, the cards, one after another. The tab bar is fixed along the bottom; a screen's own bottom action sits the tab bar's height up (`tab-bar`: 56 px plus the home indicator's safe area), so the two never overlap. Safe areas and the on-screen keyboard are respected in Safari and as an installed app.

Space is a 4 px step (4, 8, 12, 16, 20, 24, 32, 40), in pixels. In the sketch the cards sit 12 px in from the screen's edges and content sits 16 px inside a card. The sketch's 10 px gap between cards and 14 px vertical card padding are off the step; the values T0.11 uses for them are open.

### Named Rules
**The Pixel Floor Rule.** Space, radii and touch targets are in pixels, not rem: a small text setting must never shrink a button below what a finger can hit.

**The 44 Rule.** Every link and button is at least 44 by 44 CSS pixels (`touch`), even when what is drawn is smaller, like the 34 px profile initial or a 24 px icon.

## Elevation & Depth

Depth is tonal first: a white card on a grey ground (in dark, a grey card on black) is what separates one group from the next. Cards carry a shadow so faint it only softens their edge. Lifted things, sheets and dialogs, carry the overlay shadow and dim the page behind them with the scrim.

### Shadow Vocabulary
- **Card** (`box-shadow: 0 1px 3px rgb(17 24 39 / 0.06)`; dark `0 1px 3px rgb(0 0 0 / 0.4)`): every card at rest.
- **Overlay** (`box-shadow: 0 12px 32px rgb(17 24 39 / 0.18), 0 2px 6px rgb(17 24 39 / 0.1)`; dark `0 12px 32px rgb(0 0 0 / 0.55), 0 2px 6px rgb(0 0 0 / 0.4)`): sheets, dialogs and anything else that floats above the page.

### Named Rules
**The Two Heights Rule.** There are two heights: a card on the ground, and an overlay above the page. Nothing else gets a shadow.

## Shapes

Soft, rounded rectangles in the manner of iOS grouped lists. Three radii:
- **Control** (8 px, `sm`): buttons, fields and the focus ring's corners.
- **Card** (14 px, `md`): every card, which is a grouped section.
- **Pill** (999 px): round and capsule shapes, such as the Log button, the profile initial and the ends of a macro bar.

Rows inside a card are divided by a 1 px hairline, not by gaps or separate cards. Icons in the sketch are drawn as 24 px line icons with a 2 px stroke and round ends; which icon set the app uses is open for T0.11.

## Components

No component has been built yet: the shell and the mock screens are T0.11. What follows is the approved sketch of the shell and Today, read through the tokens. Where the sketch and `tokens.css` differ, the tokens win.

### Buttons
- **Shape:** control corners (8 px), at least 44 px tall.
- **Primary:** accent fill with on-accent text; accent-press while pressed.
- **Destructive:** danger fill with on-danger text; danger-press while pressed. Only for actions that delete or remove.
- **Icon buttons:** a 24 px icon in a 44 by 44 target, coloured accent when it adds something (the "+" on a meal card) and secondary ink when it moves (the date chevrons).
- **Focus:** the one focus ring, described under Inputs.
- **Secondary, plain-text and disabled buttons:** open for T0.11.

### Cards / Containers
- **Corner Style:** 14 px (`md`).
- **Background:** surface.
- **Shadow Strategy:** the card shadow (see Elevation & Depth).
- **Border:** none.
- **Internal Padding:** 16 px across; the vertical padding is open (see Layout).

### Diary rows (inside a meal card)
- A meal card's header holds the meal's name in ink and bold, its energy beside it in secondary ink, and the "+" button on the right.
- Each entry is a row below a hairline: the food's name in body ink, its portion under it in footnote secondary ink, and its energy on the right in secondary ink, tabular.

### Inputs / Fields
- **Style:** the tokens give a field the sunk fill, the control line around it (rule-strong) and control corners. No field has been drawn yet; the rest is open for T0.11.
- **Focus:** one ring everywhere, a 3 px focus-blue outline 2 px outside the element, with 8 px corners. The caret is the accent.

### Navigation
- **Tab bar:** five places, Today, Foods, Log, Goals, More, along the bottom on the surface colour with a hairline above. Each place is a 24 px line icon over a caption label.
- **States:** the current place in accent; the others in secondary ink.
- **Log:** the middle place is a round accent button, 48 px across in the sketch, with an on-accent "+" and no visible label; its accessible name is "Log food".
- **Top of a screen:** the large title; on Today, the date stepper and the profile initial (a 34 px accent circle with the member's initial, in a 44 px target, named "Viewing Alex. Switch profile" in the sketch). How the header shows that someone else's profile is open, and that it is read-only, is open for T0.11.

### The energy ring (signature)
The first card on Today. A ring 132 px across with a 12 px stroke, starting at the top and running clockwise: the track in accent-tint, the arc in accent. Inside it, the energy left in title 1 ink, with "kcal left" under it in footnote secondary ink. Beside it, three rows (Goal, Food, Water) with the label in secondary ink on the left and the number in ink on the right. Below it, the macro bars and the coach's line. What the ring shows when the member is over the target is open for T0.11; it must say so in words as well as in shape.

### Macro bars
Three equal columns, protein, carbs, fat. Each has its name in footnote ink, semibold; a 6 px bar with pill ends, the track in rule and the fill in the macro's colour; and "eaten / goal g" under it in footnote secondary ink.

### The coach's line
One short sentence at the foot of the energy card in subhead. The finding is in warn and bold ("Protein is 48 g behind."); the suggestion that follows is in secondary ink. It is a coach, not a judge: plain about the number, never shaming.

### Screen states
Every screen handles loading, empty, error, offline, and someone else's profile read-only. Loading uses skeleton shapes in the skeleton colour. The notice colours exist for telling the member about the app's state. How each state looks beyond that is open for T0.11.

## Do's and Don'ts

### Do:
- **Do** take every colour, size and radius from the tokens, through Tailwind classes (`bg-surface`, `text-ink-secondary`, `rounded-md`, `min-h-touch`). Tailwind's own palette is cleared, so a colour that is not a token produces no CSS.
- **Do** take every word a person sees from `apps/web/src/strings/`, and never assemble a sentence from fragments in a component.
- **Do** design each screen at 390 px first, and check it in iOS Safari and as an app installed to the home screen before calling it done.
- **Do** give every link and button a 44 by 44 px target.
- **Do** handle loading, empty, error, offline, and someone else's profile read-only on every screen.
- **Do** say over and under a goal in words or shape as well as colour.
- **Do** add a new text or graphic pairing to `tokens.test.ts` before using it, and check it in both themes.
- **Do** let motion use the one motion token (200 ms, `cubic-bezier(0.16, 1, 0.3, 1)`), and let it fall away when the device asks for reduced motion.

### Don't:
- **Don't** write a hex colour or a `dark:` variant in a component; `theme-classes.test.ts` fails on either.
- **Don't** add a second accent colour, or use a macro colour for anything but its nutrient.
- **Don't** size text in pixels, or space, radii and touch targets in rem.
- **Don't** make dark by inverting light, or by reading `prefers-color-scheme` in a component.
- **Don't** use aggressive dark-neon styling, flames, "beast mode" or hype.
- **Don't** turn Today into a dense dashboard of charts and tiles.
- **Don't** use the word Cloudflare or its flare shapes in the name, icon or logo.
