# Exercise sources

What each source of the exercise catalog is licensed under, as read, when, and at which version (T3.3, 21 Dec 2026). The build plan asks for each library's content license to be "confirmed and recorded"; this is the record. The content itself is never in this repository: an install's owner fetches it into their own install (`docs/phase-3-plan.md` §4.3 and §4.4).

Read again, and update this file, whenever the commit or the API version below changes.

## Free Exercise DB

| | |
| --- | --- |
| Where | `yuhonas/free-exercise-db` on GitHub; the combined file `dist/exercises.json` |
| Read at | commit `a304abf2afcf2d2e89db658431f2a1ae52b5ebf1` (the default branch's head on 21 Dec 2026) |
| Data | The Unlicense (`LICENSE`): public domain. The README says the data was "adapted and re-worked" from `wrkout/exercises.json` |
| Pictures | **Not cleared.** The README says they "were originally sourced from an upstream project. Do not assume they are public domain; review copyright ownership before using them in commercial or public-facing projects", and points to its issue 13. Not imported (decision 1) |
| Stored license | `unlicense`; no author; the address is the exercise's folder at that commit |

What the file holds at that commit: 897 exercises, each with a unique `id`. Every one has `force`, `level`, `mechanic`, `equipment` and `category` set, from the lists the plan's §2 names (3, 3, 2, 12 and 7 values; 17 muscles). **895 have instructions; 2 have an empty list** (`Iron_Cross`, `Side_Jackknife`). 873 name pictures and 24 name none. Instruction lists run from 1 to 13 steps, mostly 3 to 6.

## wger

| | |
| --- | --- |
| Where | wger's public server, `https://wger.de/api/v2/`, no key needed to read; pictures at `https://wger.de/media/exercise-images/...` |
| Read on | 21 Dec 2026, `GET /api/v2/exerciseinfo/?limit=100` and its next nine pages, and `GET /api/v2/license/` |
| Code | AGPL-3.0-or-later (its README). Not used: only its data is read |
| Data | "Creative Commons (see individual entries)". Each exercise, each translation (an exercise's name and instructions in one language) and each picture carries its own license and author |
| Licenses it can name | `/api/v2/license/`: 1 CC-BY-SA 3, 2 CC-BY-SA 4, 3 CC0 1.0, 4 CC-BY 4, 5 ODbL |

What the server held on 21 Dec 2026:

- **988 exercises**, every one with an English translation; **963** of them have English instructions of 20 characters or more, and 25 have none worth showing.
- **Exercise licenses**: CC-BY-SA 4.0 for 830, CC-BY-SA 3.0 for 132, CC0 for 26. None is CC-BY 4.0 and **none is ODbL**, so the plan's rule (an entry under ODbL is not imported) refuses nothing today. 893 name an author; 95 name none.
- **English translations** (the text shown): CC-BY-SA 4.0 for 840, CC-BY-SA 3.0 for 128, CC0 for 20; 868 name an author. **The instructions' license is the translation's, not the exercise's**, and the two can differ, so the catalog stores the translation's license and author with the instructions.
- **Pictures**: 402 on 290 exercises, all on `wger.de`. Licenses: CC-BY-SA 4.0 for 308, CC-BY-SA 3.0 for 88, CC0 for 6. **104 name no author** (101 of them CC-BY-SA 4.0), and none of those has an author history. 300 are marked as their exercise's main picture. **46 are marked `is_ai_generated`**; the owner decided on 21 Dec 2026 that they are imported as the rest. Formats by extension: PNG 265, JPEG 86 (`jpg`, `jpeg`, `jfif`), WebP 45, GIF 5, AVIF 1, every one of them a type `blobs.ts` already recognizes from its first bytes. One WebP was fetched and was 89 KB, so all 402 are likely about 35 MB.
- 178 videos, which the plan does not import.
- Instructions are HTML (`description`), with a Markdown-like copy beside them (`description_source`). Showing them as plain steps changes their format, not their words.

What its server asks of a client:

- **Its `robots.txt` says `Disallow: /api/v2` to every user agent.** The API itself answered every request without a key, a challenge or rate-limit headers. Its website's pages are behind Anubis, a proof-of-work check against bots; the API and the media were not. `robots.txt` is addressed to crawlers, and the catalog import is not one: it runs once when the owner asks for it, reads about ten pages and the pictures, and names itself in its `User-Agent`. Still, it reads a path the site asks robots not to read. The owner was told, and decided on 21 Dec 2026 that the import reads wger this way, only when run by them or an admin.
- An answer of 100 exercises is about 1.1 MB.

Stored for each: the exercise's license as `cc-by-sa-4.0`, `cc-by-sa-3.0` or `cc0`; the translation's for the instructions; each picture's own; the author where one is named; the exercise's ID and UUID at wger, from which its page's address is made (`https://wger.de/en/exercise/<id>/view-base`, the form wger's own site links to; T3.5 found it answers, but behind the bot check, so its content could not be read); and the picture's own address. Where a CC-BY-SA work names no author, the credit is "wger contributors", with the link.

## How the import reads them (T3.5)

Built on 21 Dec 2026 (`docs/phase-3-plan.md` §5.2). Free Exercise DB is read as the one file at the commit above, which the shared package names (`FREE_EXERCISE_DB_COMMIT`). wger is read through `exerciseinfo`, a page of 100 at a time, and its pictures only from under `https://wger.de/media/`, eight a stage, only when the owner or an admin runs the import, with a `User-Agent` that names the app. Text or a picture under ODbL is left out. A wger exercise with the same name as one of Free Exercise DB's adds only its pictures beside that one, each with its own credit; its words are not used. Free Exercise DB's pictures are never fetched.

