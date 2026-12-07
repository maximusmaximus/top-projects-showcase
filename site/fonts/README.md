# Fonts

Both faces are Max Infeld's own Xerographer Fonts, from https://github.com/maximusmaximus/xerographer-fonts (catalog: https://fonts.grok.me).

| File | Face | Used for |
| --- | --- | --- |
| `TrainStation-sub.woff2` | Train Station (basic / sans serif) | slide titles, headings and big numbers |
| `Modernism-Bold-sub.woff2` | Modernism Bold (techno) | small labels and counters |

Each is a Latin subset (basic letters, digits, punctuation, Latin-1) re-saved as WOFF2 with the name table trimmed to family, style and PostScript names:

```
pyftsubset <font>.ttf --unicodes="U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018-201D,U+2022,U+2026" \
  --flavor=woff2 --layout-features=kern --name-IDs=1,2,4,6 --no-hinting --output-file=<name>-sub.woff2
```

Body text uses the system sans-serif stack on purpose.

| File | Face | Used for |
| --- | --- | --- |
| `OpenSans-Bold.woff2` | Open Sans Bold (700), SIL Open Font License 1.1 (`OFL-OpenSans.txt`) | project-name list items: title-slide tiles, end-slide list, All-projects grid, thumbnail strip. Self-hosted; no Google Fonts CDN. |
