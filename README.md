# Weekend Whats Wrapped

### ▶ [Open the site](https://herschel06.github.io/weekend-whats-wrapped/)

Every Weekend Whats recommendation from NextDraft since July 2016 (1,420 picks), in one browsable page.

- **Categories** are the sections, titled in Dave's style ("What to Book", "What to Movie", "What to Binge"…) while the filters use plain names: Books, Movies, TV Shows, Documentaries, Reading, Music & Audio, Podcasts, Food, Clothes, Products.
  Each shows its 10 newest picks; **View more** / **View all** opens the rest.
- Picks with one-off labels (e.g. "What to Eggers") were sorted into categories by hand. The ones Dave chose to keep
  hidden (e.g. an old NBA final) don't appear while browsing, only when a search matches them, under **What Else**.
- **By date** switches to one section per year instead.
- Categories come from Dave's "What to X" labels. "What to Watch" picks go to Movies or TV Shows by the words in Dave's
  note (film/movie vs. series/season). The ones the note didn't settle were sorted by hand.
- **Hand-sorted picks** are listed in `data/category_overrides.json` (recommendation id → section) and win over the
  automatic sorting. A "What to Watch" pick that is neither hand-sorted nor clear from the note shows under
  **Movies & TV**, which only appears when there is something in it.
- **Search** covers titles, labels and Dave's notes, and works together with the category filters.
- **Click any pick** to read Dave's original note, with a link to the item and to that week's newsletter.
- **Surprise me** shows a random pick from whatever is on screen, rotating through the categories.

Links were checked on Dec 5, 2026; links that no longer work are shown dotted and grey.

Plain HTML, CSS and JavaScript with no build step. The data (`data/whats.json`) is generated from NextDraft's public archive
by the `ndx.whats` pipeline in [nextdraft-discovery](https://github.com/herschel06/nextdraft-discovery).
To run locally: `python3 -m http.server` in this folder, then open http://localhost:8000/.
