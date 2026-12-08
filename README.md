# Weekend Whats Wrapped

### ▶ [Open the site](https://herschel06.github.io/weekend-whats-wrapped/)

Every Weekend Whats recommendation from NextDraft since July 2016 (1,420 picks), in one browsable page.

- **Years** are the big headings, newest first. Each shows its 10 latest picks; **View more** / **View all** opens the rest.
- **Dave's labels** ("What to Watch", "What to Book", "What to Doc"…) are the filters. Labels used fewer than 7 times are grouped under **Other**.
- **Search** covers titles, labels and Dave's notes, and works together with the labels.
- **Click any pick** to read Dave's original note, with a link to the item and to that week's newsletter.
- **Surprise me** shows a random pick from whatever is on screen.

Links were checked on Dec 5, 2026; links that no longer work are shown dotted and grey.

Plain HTML, CSS and JavaScript with no build step. The data (`data/whats.json`) is generated from NextDraft's public archive
by the `ndx.whats` pipeline in [nextdraft-discovery](https://github.com/herschel06/nextdraft-discovery).
To run locally: `python3 -m http.server` in this folder, then open http://localhost:8000/.
