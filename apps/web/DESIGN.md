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
  qr-ink: "#000000"
  qr-ground: "#ffffff"
  sleep-deep: "#3f4bb0"
  sleep-rem: "#8a3fb0"
  sleep-awake: "#8a8a90"
  zone-1: "#1c9ca0"
  zone-2: "#177e82"
  zone-3: "#126366"
  zone-4: "#0d4a4c"
  zone-5: "#093334"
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
  qr-ink-dark: "#000000"
  qr-ground-dark: "#ffffff"
  sleep-deep-dark: "#8f97ff"
  sleep-rem-dark: "#c88bef"
  sleep-awake-dark: "#8e8e93"
  zone-1-dark: "#278683"
  zone-2-dark: "#34b2ae"
  zone-3-dark: "#51cdc8"
  zone-4-dark: "#7dd9d6"
  zone-5-dark: "#a8e6e4"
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
- **Notice** (notice, on-notice): tells the member something about the app's state or a problem. As built in T0.11: a band across the top of the page for a standing condition (offline, signed out, and from T0.19 a reset link someone made for the member), an inline notice in the column for a problem with what was just tried (a wrong password), and a box under a field for that field's problem. A problem always carries the warning icon and is announced at once. Problems are never red text: red is for destructive actions only.
- **Skeleton** (skeleton): placeholder shapes while a screen loads.
- **Scrim**: what dims the page behind a sheet or dialog.
- **Sleep stages** (sleep-deep, sleep-rem, sleep-awake; T2.11): the stages of a night in Trends, with the accent for light sleep. Never used for anything else, and never read by colour alone (see Charts).
- **Heart-rate zones** (zone-1 to zone-5; T3.22): five steps of one hue, the accent's teal, darker for a higher zone in light and lighter in dark, so zone 5 always stands out most from the card. They draw time in zones in Trends and on an activity, stacked from zone 1 at the foot, and are always told apart by order and named in the table. No zone is a warning colour, and none means good or bad (feature spec §60.4).
- **QR code** (qr-ink, qr-ground): black on white in both themes, on purpose, since not every scanner reads a code drawn the other way round. Used only for QR codes (T0.11).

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
- **Timer** (700, 64 px, 1): a running timer's time, the one number on its screen, read from arm's length in a workout (T3.11, for review at T3.12).
- **Large** (800, 34 px, 1.2, -0.02em): a screen's large title, such as "Today".
- **Title 1** (800, 28 px, 1): the number in the energy ring.
- **Title 2** (22 px): defined; no use is set yet.
- **Title 3** (700, 20 px, 1.2): section titles.
- **Body** (400, 17 px, 1.35): rows, buttons, fields. A food's name in a diary row.
- **Subhead** (15 px): secondary rows, the summary beside the ring, the coach's line.
- **Footnote** (13 px): units and small print, a row's portion ("60 g"), macro labels and amounts, "kcal left".
- **Caption** (600, 12 px): tab labels.

The sketch set meal card headings at 17 px bold, while the tokens name title 3 for section titles. Today's mock (T1.2) uses body, bold, as the sketch does: a meal card is a group of rows, not a section of the page, and title 3 stays for section titles such as the groups on All nutrients.

### Named Rules
**The Dynamic Type Rule.** Text is sized in rem from the type tokens, so it follows the member's text-size setting. No font size in pixels in a component.

**The Tabular Rule.** Numbers are set in tabular figures so that columns of amounts line up.

## Layout

Mobile first, at 390 CSS pixels. Two columns are not a Phase 1 goal, and no breakpoint is defined.

A screen is a column of cards on the grouped ground. At the top, the large title on the left; on Today, the date with a previous and next chevron, and the profile initial, on the right. Below it, the cards, one after another. The tab bar is fixed along the bottom; a screen's own bottom action sits the tab bar's height up (`tab-bar`: 56 px plus the home indicator's safe area), so the two never overlap. Safe areas and the on-screen keyboard are respected in Safari and as an installed app.

Space is a 4 px step (4, 8, 12, 16, 20, 24, 32, 40), in pixels. In the sketch the cards sit 12 px in from the screen's edges and content sits 16 px inside a card. The sketch's 10 px gap between cards and 14 px vertical card padding were off the step; T0.11 puts 12 px between cards and 16 px inside a card on every side, and 24 px above a section title.

At tablet width the layout stays a phone's: the signed-in column is at most 640 px wide and centred, with the tab bar's places centred under it; the screens with no navigation (signing in, accepting an invitation) are at most 480 px. A sheet keeps the column's width.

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

Rows inside a card are divided by a 1 px hairline that starts 16 px in, as in iOS, not by gaps or separate cards. Icons are 24 px line icons with a 2 px stroke and round ends, as in the sketch: T0.11 takes them from Lucide (`lucide-react`, ISC licence), the set Recipeflare uses. Tab icons: Today a calendar, Foods an apple, Log a plus, Goals a target, More three dots.

## Components

T0.11 built the shell and the Phase 0 screens from the approved sketch, read through the tokens; their components are in `src/ui/` and `src/shell/`. Where the sketch and `tokens.css` differ, the tokens win. The choices T0.11 made where this file left a question open are marked "T0.11" below, and stand once the owner approves the mock screens.

### Buttons
- **Shape:** control corners (8 px), at least 44 px tall.
- **Primary:** accent fill with on-accent text; accent-press while pressed.
- **Destructive:** danger fill with on-danger text; danger-press while pressed. Only for actions that delete or remove.
- **Icon buttons:** a 24 px icon in a 44 by 44 target, coloured accent when it adds something (the "+" on a meal card) and secondary ink when it moves (the date chevrons).
- **Focus:** the one focus ring, described under Inputs.
- **Secondary** (T0.11): the control line around it, accent text, no fill; a sunk fill while pressed. The alternative to a primary button, such as signing in with a password under the passkey.
- **Plain** (T0.11): accent text with no edge, for a lesser action such as "Not now".
- **Disabled** (T0.11): the same button at 40% opacity. A button that is working shows a turning icon and says what it is waiting for ("Signing in…").
- **Long labels** wrap inside the button, centred, so the largest text sizes never cut a word off.

### Cards / Containers
- **Corner Style:** 14 px (`md`).
- **Background:** surface.
- **Shadow Strategy:** the card shadow (see Elevation & Depth).
- **Border:** none.
- **Internal Padding:** 16 px on every side (T0.11; see Layout). A card of rows has none of its own: each row brings its own.

### Diary rows (inside a meal card)
- A meal card's header holds the meal's name in ink and bold, its energy beside it in secondary ink, and the "+" button on the right.
- Each entry is a row below a hairline: the food's name in body ink, its portion under it in footnote secondary ink, and its energy on the right in secondary ink, tabular.

### Inputs / Fields
- **Style:** the sunk fill, the control line around it (rule-strong) and control corners, at least 44 px tall, text at body size so iOS Safari does not zoom in. The label is above in subhead, semibold, and always shown; there are no placeholders standing in for labels. A hint is under it in footnote secondary ink (T0.11).
- **A problem** (T0.11): the field's line doubles in width and the problem sits under it in the notice colours with the warning icon, tied to the field for assistive technology.
- **A fixed value**, such as the address an invitation is for, is shown in a box with a hairline edge and no fill.
- **A QR code** (T0.11) is 200 px square, black on white with the standard's quiet zone, centred in its card, and named for assistive technology. On the authenticator screen it sits under the link that opens the app on the same phone, for setting up an app on another device.
- **Codes** (setup keys, backup codes) are set in the system's monospaced face, so 0 and O, 1 and l are told apart (T0.11).
- **Focus:** one ring everywhere, a 3 px focus-blue outline 2 px outside the element, with 8 px corners. The caret is the accent.

### Navigation
- **Tab bar:** five places, Today, Foods, Log, Goals, More, along the bottom on the surface colour with a hairline above. Each place is a 24 px line icon over a caption label.
- **States:** the current place in accent; the others in secondary ink.
- **Log:** the middle place is a round accent button, 48 px across in the sketch, with an on-accent "+" and no visible label; its accessible name is "Log food".
- **Top of a screen:** the large title; on Today, the date stepper and the member's initial (a 34 px accent circle in a 44 px target, named "Signed in as Alex. Account"), which leads to More. Each member sees only their own data (the owner's decision of 1 Dec 2026), so the initial is always the signed-in member's and switches nothing. A screen inside a place, such as Passkeys inside More, has a back link above the title: a chevron and the place's name, in the accent.
- **No profile switcher.** T0.11 first drew one, with a band for viewing someone else's profile and the Log button unavailable on a read-only one. The owner removed them on 1 Dec 2026, when family sharing was dropped.
- **Signed-in screens with no navigation** (signing in, accepting an invitation, the passkey prompt after signing up): the app's name in accent subhead over the large title, then the cards.

### The energy ring (signature)
The first card on Today. A ring 132 px across with a 12 px stroke, starting at the top and running clockwise: the track in accent-tint, the arc in accent. Inside it, the energy left in title 1 ink, with "kcal left" under it in footnote secondary ink. Beside it, three rows (Goal, Food, Water) with the label in secondary ink on the left and the number in ink on the right. Below it, the macro bars and the coach's line. Over the target (T1.2), the ring is full and a second arc in the coach's amber laps it from the top for the amount over, at most one more turn; inside, the amount over in ink and "kcal over". The words say it as well as the shape. The amber arc is told from the teal by hue and by those words; its contrast is checked against the card. With no target there is no ring: the energy eaten in title 1, "kcal eaten" under it, and the ways to get a target. The Goal row is a button that opens "How today's target is worked out".

### Macro bars
Three equal columns, protein, carbs, fat. Each has its name in footnote ink, semibold; a 6 px bar with pill ends, the track in rule and the fill in the macro's colour; and "eaten / goal g" under it in footnote secondary ink.

### The coach's line
One short sentence at the foot of the energy card in subhead. The finding is in warn and bold ("Protein is 48 g behind."); the suggestion that follows is in secondary ink. It is a coach, not a judge: plain about the number, never shaming. "You are on target for today." is in ink, bold: amber is for behind and over (T1.2).

### Nutrient rows (T1.2)
On Today's nutrients card and All nutrients: the name in body, the amount on the right in secondary ink, and against a goal a 6 px bar with the reading under it in footnote ("48 g to go", "400 mg under your limit") and the goal on the right. Protein, carbs and fat keep their own colours; every other bar is in the accent. Over a limit or a target the reading is in warn and semibold. An unknown amount is a dash, named "Not known" for assistive technology.

### Add food (T1.3)
- **Search field:** the one field whose label is not shown above it. A search box reads as one on iOS, so its label ("Search foods") is the placeholder, beside a magnifier, and is also its accessible name. Scan is a secondary button beside it.
- **Lists:** Recent, Favourites and Meals are a segmented control: three equal parts on the sunk fill, the chosen one a card-coloured pill with the card shadow, each part 44 px tall.
- **Food rows:** the name in body; under it in footnote secondary ink the brand, then the energy for the basis ("46 kcal per 100 ml"), or on Recent the amount last logged and its energy. At the end, whose it is in footnote secondary ink, a filled accent star for a favourite, and a chevron.
- **Provider sections:** a subhead title in secondary ink ("From Open Food Facts") over a card of rows; a provider that is down says so in its own card with the warning icon in amber and "Try again".
- **The viewfinder:** the camera's picture fills a 300 px panel with card corners, black in both themes (`camera`, with `on-camera` text and frame), with a hairline so it keeps its edge on the dark ground. The frame is a 2 px rounded outline; the light is a 44 px button at its top right.

### Foods and meals (T1.4)
- **Segmented controls** (`ui/Segmented.tsx`): Foods and Meals, and the filter (All, Yours, Household, Favourites), each as Add food's lists are drawn.
- **A food or a meal opened:** its mark in subhead semibold and one footnote line saying who sees it and who may change it; then a full-width primary Log beside a 44 px star; then Edit and Delete side by side, or Make my own copy. Delete is outlined with danger text: it only opens the question, and the question's own button is the danger fill.
- **Switch** (`ui/Switch.tsx`): iOS's switch, 51 by 31 px, accent when on, in a row whose whole height is the 44 px target, with a footnote under it saying what the setting means as it stands.
- **An item no longer available:** a circle-slash icon in amber, its name struck through in secondary ink, "No longer available" in amber, and no energy.
- **A choice not offered** (a meal that would go too deep): listed, greyed, with the reason under it in amber, so the member sees why it is missing.

### Goals and settings (T1.5)
- **A choice list** (`ui/ChoiceList.tsx`): the iOS settings list for one choice from a few: a row per option with a footnote line under it, a check in the accent on the chosen one. An option not offered stays listed in secondary ink with its reason in amber ("Not offered under 18"), so a member under 18 sees every choice.
- **A card of facts:** a label in body ink on the left and its value in secondary ink on the right, rows divided by the hairline, an Edit link in the card's top right.
- **Settings screens** save with one primary button at the foot, which says "Saved" after a save; a change that moves the energy target says so in a notice above it before saving.
- **Body fields:** feet and inches, and stones and pounds, are two fields side by side under one label.

### The Undo band (T1.2)
After a delete, or water added from a button, a band floats the tab bar's height up for five seconds: the card colour with the overlay shadow, what happened on the left and "Undo" in the accent on the right. It is an overlay, so it takes the overlay shadow, and it is a status, not a notice.

### Charts (T2.11)

Trends' charts are this app's own, drawn as SVG by React in `src/ui/charts/` with `d3-scale` and `d3-shape` for the arithmetic (the Phase 2 plan's §7.3, decision 4). Four shapes cover every section: bars against a goal (`BarChart`), a line with points (`LineChart`), a pair a day (`RangeBarChart`, blood pressure) and stacked bars (`StackedBarChart`, sleep). Each sits in `ChartFrame`, which draws the axes, the mark and the touch and keyboard behaviour, so every chart reads the same way. The house style, for the design gate (T2.13):

- **One series per chart**, except the three macros, which are three small charts under energy, each in its own colour.
- **The accent for the member's own values**: bars, points and lines. A macro keeps its fixed colour.
- **A goal is a quiet line**: dashed, 1.5 px, in secondary ink, stepped where the goal changed and broken on a day with none. A fast's target is a short ink mark across its bar.
- **At most three lines across**, hairlines in the rule colour, their values in a gutter on the right in footnote secondary ink. Bars start at zero; a line fits its values (weight's axis does not start at zero). The values fill the plot, with a little room above, rather than stopping at a round top.
- **The first, middle and last dates** along the foot, in footnote secondary ink.
- **Bars** are most of their slot, 1.5 to 24 px wide, with rounded tops only. A day with nothing logged is a gap, never a zero.
- **Points** are solid dots; an estimated body fat is a ring. A day taken several times has a faint bar of the accent from its lowest to its highest behind its point. Weight's points sit under its smoothed line, drawn as a curve; readings are joined with straight lines, so no shape is invented between them.
- **Sleep's stages** stack from the foot: deep (solid, sleep-deep), light (solid, accent), REM (hatched, sleep-rem), awake (outlined, sleep-awake), a hair apart, with a key under the chart in the same order. A night without stages is a plain accent bar.
- **Heart-rate zones** stack from the foot, zone 1 to zone 5, each solid in its zone token, a hair apart, with a key under the chart in the same order (T3.22). Time below zone 1 is in the table, not the chart.
- **Training days** is a strip of days, one small rounded square a day in rows of a week, filled in the accent on a day with training and outlined in rule-strong on a day without; past 90 days it becomes a bar a week, 0 to 7 (T3.22). A day without training is outlined, never coloured as missed.
- **The value under a finger** replaces the headline in the line above the chart: the day (or week, or month) and its value, with the goal where there is one. The marked slot keeps its full colour, the rest fall to 40%, and a hairline in secondary ink runs through it. Nothing floats over the chart. Lifting the finger brings the headline back.
- **A headline** is a number in title 1, its unit in subhead secondary ink beside it, and its words in footnote under it. With Compare on, a line in ink under that gives the range before and the difference, a signed number with no arrow or colour. The smaller charts (macros, mood and energy) use body bold for the number.
- **No animation**: a chart is drawn at once, at the width its card gives it.
- **Every chart has "Show as table"**, and its spoken summary says the table follows. To a screen reader a chart is one image named by its summary; it is one stop for the keyboard, and the arrow keys move the mark.
- **Grouping**: up to 90 days a bar is a day, then a week (the member's first day of the week), then beyond two years a month. Weight and readings keep a point a day up to a year.

### Training's library (T3.9)
- **The muscle diagram** (`pages/training/MuscleDiagram.tsx`): this project's own drawing of a body, front and back side by side, drawn on the phone. The body is the sunk fill with the control line; a muscle the exercise mainly works is filled in the accent, one it also works is outlined in the accent at 2 px on the card colour, and every other muscle is a hairline. A key under it says which is which, and a line under that says the same in words ("Works: chest. Also: shoulders and triceps."), which is what a screen reader reads: the drawing is never the only way to know. Shown wherever an exercise has no licensed picture.
- **Pictures** sit full width at the top of their card, 4:3 on the sunk fill, each with its credit under it in footnote secondary ink and a link to it at its source; several are stepped with chevrons or swiped.
- **The library's filters** are three pills under the search (Muscle, Equipment, Whose), each opening a sheet of choices; a set filter is filled in the accent and says its value.
- **A catalog exercise has no mark.** A member's own carries Yours, Household or Private, as a food does.
- **The band for a workout in progress** is a notice band, under the offline band and the reset notice, with "Resume".

### Screen states
Every screen handles loading, empty, error and offline. As built in T0.11:
- **Loading:** skeleton shapes in the skeleton colour where the content will be, pulsing gently, still when the device asks for reduced motion; "Loading…" for assistive technology.
- **Empty:** a plain sentence in the card where the rows would be ("You have no passkey yet.").
- **Error:** a card in place of the content, with the warning icon in the coach's amber, a bold title saying what did not arrive, a line saying what to do, and "Try again".
- **Offline:** the notice band at the top. A screen whose action needs a connection says so beside the action and disables it.
- **Signed out:** the notice band at the top with "Sign in again"; what is on screen stays.

### The app icon

As built in T0.12: the energy ring, three quarters full, white on the accent teal, with a faint track for the quarter left (`apps/web/public/icon.svg`). The home screen icon and the manifest's icons are drawn from it by `scripts/make-icons.mjs`, square to the edges where iOS and Android cut their own shape. The bars around the installed app take each theme's ground colour. The owner reviews it on a phone with the screens.

## Do's and Don'ts

### Do:
- **Do** take every colour, size and radius from the tokens, through Tailwind classes (`bg-surface`, `text-ink-secondary`, `rounded-md`, `min-h-touch`). Tailwind's own palette is cleared, so a colour that is not a token produces no CSS.
- **Do** take every word a person sees from `apps/web/src/strings/`, and never assemble a sentence from fragments in a component.
- **Do** design each screen at 390 px first, and check it in iOS Safari and as an app installed to the home screen before calling it done.
- **Do** give every link and button a 44 by 44 px target.
- **Do** handle loading, empty, error and offline on every screen.
- **Do** say over and under a goal in words or shape as well as colour.
- **Do** add a new text or graphic pairing to `tokens.test.ts` before using it, and check it in both themes.
- **Do** let motion use the one motion token (the `transition-ff` class) (200 ms, `cubic-bezier(0.16, 1, 0.3, 1)`), and let it fall away when the device asks for reduced motion.

### Don't:
- **Don't** write a hex colour or a `dark:` variant in a component; `theme-classes.test.ts` fails on either.
- **Don't** add a second accent colour, or use a macro colour for anything but its nutrient.
- **Don't** size text in pixels, or space, radii and touch targets in rem.
- **Don't** make dark by inverting light, or by reading `prefers-color-scheme` in a component.
- **Don't** use aggressive dark-neon styling, flames, "beast mode" or hype.
- **Don't** turn Today into a dense dashboard of charts and tiles.
- **Don't** put a range band, a colour or a word of judgement behind or on a chart: the app is a record (feature spec §18.4).
- **Don't** use the word Cloudflare or its flare shapes in the name, icon or logo.
