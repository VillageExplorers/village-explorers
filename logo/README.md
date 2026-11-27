# Village Explorers logo system

Logo A, the trail-vein leaf. Approved 26 Nov 2026; finalised with outlined wordmarks the same day. Use these files rather than redrawing anything.

## Folders

| Folder | What's in it | Use it for |
|---|---|---|
| `production/svg/` | 21 outlined SVGs: 3 layouts × 7 colourways | Websites, apps, documents. No fonts needed. |
| `production/png/` | 63 transparent PNGs, 3 widths per SVG | Slides, social, email, tools that can't take SVG |
| `print/pdf/` | 12 vector PDFs at real size | Learning packets, activity cards, merchandise |
| `print/svg/` | The same 12 print files as SVG | Printers or tools that prefer SVG |
| `favicons/` | `favicon-16/32/48` as SVG and PNG, plus `favicon.ico` | Browser tabs and bookmarks |
| `masters/live-text/` | 16 editable wordmark SVGs with live Fraunces text | Future brand development only, not production |
| `masters/fonts/` | Fraunces variable fonts (roman and italic) and `OFL.txt` | Editing the masters |
| `masters/*.js, *.py, *.json` | Build scripts and the extracted glyph outlines | Rebuilding everything |

## Layouts and colourways

Layouts: `horizontal` (primary), `stacked`, `symbol` (the standalone leaf).

| Colourway | Use on |
|---|---|
| `color` | Parchment, white or light backgrounds. Default choice. |
| `reversed` | Deep Forest or other dark backgrounds |
| `sage` | Sage Meadow backgrounds (spark in forest, no seed) |
| `forest` | One colour, Deep Forest |
| `parchment` | One colour, Parchment, on dark photos or forest |
| `black` | One colour, black: faxes, stamps, newspaper, laser printing |
| `white` | One colour, white: dark merchandise, photo overlays |

In every one-colour version, the trail dots are cut out of the leaf.

## Print

- PDFs are sized 120 mm (horizontal), 70 mm (stacked) and 40 mm (symbol) wide. They are vectors, so scale them freely.
- `2color` uses two inks: Deep Forest #304D3B and Honey Gold #EAC66B. The clay seed prints in honey, so the job needs only two inks.
- The trail dots and stem are 0.4 grid units heavier than on screen, so they survive ink spread.
- Colours are RGB. Ask the printer to match #304D3B and #EAC66B, or to convert to CMYK, and check a physical proof.
- `white` PDFs show white artwork on a transparent page, so they look blank on screen. That is expected.

## Rules

- Clear space: the height of the spark (about one-fifth of the symbol) on every side.
- Minimum size: horizontal 120 px / 30 mm, stacked 80 px / 22 mm, symbol 16 px / 6 mm.
- Don't recolour the leaf honey or clay, straighten the trail, put a circle around the symbol, or reset the name in another font.
- Logo B (hillside badge) is archived and is not part of this system.

## Wordmark details

The wordmark is Fraunces at optical size 72, with the Soft axis at 50 and Wonky on. "Vıllage" is roman, weight 620. "Explorers" is italic, weight 480. The dot on the i is replaced with a small leaf at the same angle as the symbol. Glyph positions come from the approved browser render, kerning included. Before replacing the live text, the outlines were checked against it at 8× scale; they differ by less than 1 px at that scale.

## Rebuild

```
python -I masters/outline_glyphs.py masters/fonts masters/wordmark-glyphs.json
node masters/build-logo.js
node masters/render.js <temp-folder> all
python -I masters/postprocess.py <temp-folder> .
```

`render.js` uses headless Chrome or Edge to make the PNGs and PDFs.

## License

Fraunces is © 2018 The Fraunces Project Authors and is licensed under the SIL Open Font License 1.1. See `LICENSE-Fraunces-OFL.txt` and `masters/fonts/OFL.txt`. The production and print files contain outlines only, with no font data.
