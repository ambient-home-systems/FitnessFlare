# T0.10: three visual directions

30 Nov 2026. Three directions for the app's shell and the Today screen, for the owner to choose one.

**Chosen: C, the category standard**, by the owner on 30 Nov 2026, with Apple Health and Fitness as the products whose finish it should match. It is recorded in [apps/web/DESIGN.md](../../../apps/web/DESIGN.md), with its tokens in `apps/web/src/styles/tokens.css`. One value moved on the way: the light accent was darkened from `#0b7f7a` to `#0a7570` so that accent text passes 4.5 to 1 on the grey ground. A and B are kept here as the record of what was offered. Each is a sketch of an iPhone's first screen (390 by 844 CSS pixels), in light and dark, with invented people and food. Open the HTML files in a browser at that width, or look at the PNGs: light on the left, dark on the right.

The product brief they answer is [PRODUCT.md](../../../PRODUCT.md). All three show the same day, so only the direction differs: Alex has eaten 1,410 of 2,250 kcal, protein is behind, breakfast and lunch are logged. The navigation is the same in all three (Today, Foods, Log, Goals, More), since the plan's Phase 1 screens need those places whichever direction is chosen. Only the chosen direction goes on to `apps/web/DESIGN.md` and tokens.

## A. The family calendar

![Direction A, light and dark](a-family-calendar.png)

- **Idea.** The household's wall planner, where each person has their own coloured pen. Each member has a colour, and whose day is on screen is the first thing the screen says.
- **Signature move.** The member's colour owns the top of the screen, a flat field behind a tear-off-calendar date. The profile switcher is the calendar's key: a tab per member in their colour. Opening Jordan's day repaints the shell in Jordan's colour, so one person's day is never mistaken for another's.
- **Palette.** A cool light grey ground and white surfaces; one strong colour per member (cobalt, tomato, green and more), used flat and full-width, never as gradients or small chips. Amber-brown for a coaching warning.
- **Type.** Archivo, a sturdy grotesque with narrow widths: the date numeral is set condensed and very large, the rest at normal width. Figures are tabular.
- **The goal card.** Goal, Food and Left as three labelled segments, Left the largest. Macros as flat bars in the member's colour. The coach's line sits under them.
- **Taken from the ideas it beat.** From a zoo guide map: colour committed as flat fields across whole regions. From a boarding pass: the goal card as labelled segments with tabular figures. From a star atlas: one fixed scale of sizes for how important a number is, with Left at the top of it.
- **Honest risk.** Member colours have to be chosen so that each passes contrast with white text in both themes, which limits the set to deeper colours. With many members, the tab row needs to scroll.

## B. The label

![Direction B, light and dark](b-nutrition-label.png)

- **Idea.** Everyone in the house reads the nutrition panel on a packet. Today is set as that panel: the day's totals are the day's label.
- **Signature move.** The panel's rule system: a heavy bar under the title, a medium bar above Left, hairlines between nutrients, and a "% of goal" column where a packet has "% daily value". Each member's label is printed in their own ink colour (Alex's is deep cobalt), so whose label it is shows without a band of colour.
- **Palette.** White paper and one ink per member; dark mode inverts it to light ink on near-black. Red only for what is behind or over.
- **Type.** Libre Franklin, in the Franklin Gothic family that packets use, from regular to black. Left is the biggest number on the screen.
- **Honest risk.** This is my own top candidate rather than the one the roll dealt, and it is the more familiar idea: food apps borrow the panel often. It is austere, with little colour, which may feel clinical to a teenager. Every later screen (workouts, sleep, reports) has to be designed in the same ruled grammar.

## C. The category standard

![Direction C, light and dark](c-category-standard.png)

- **Idea.** The familiar food-tracker layout, played straight: a ring for the energy left, three colour-coded macro bars, meals as rounded cards on a grey ground, the iPhone's own type, one teal accent.
- **Why it is here.** It is the way every comparable app looks, so it costs nothing to learn. It is the safe choice, offered in earnest.
- **Honest risk.** It looks like every other tracker, including the one it replaces in spirit, and has nothing of the household in it. Whose profile is open is shown only by a small initial. Rings and soft cards stand in for a point of view.

## How these were made

The directions were derived from things the household knows by heart (a nutrition panel, a family wall calendar, a lunchbox, a receipt, a transit map, a measuring jug, a scoreboard), not from fitness apps. A seeded roll then chose which to lead with (seed reference `seed:e7428aeb3697583f`). Six outside ideas were dealt against it and weighed for how readily the household would recognise them and how clear the product would be. None beat the lead, and three lent it a discipline, listed under A. The direction is the owner's choice; the roll only decides the order of the cards.
