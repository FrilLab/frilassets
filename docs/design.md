# Design

FrilAssets shares its look with [FrilLab](https://frillab.com): neutral, quiet and small. The assets are the colorful part.

## Principles

- **Assets first.** Real assets appear on the first screen. No slogans, invented numbers or decorative pictures.
- **Only what works.** A link, filter or button appears when it has something to do. A viewer button exists only for types that support it.
- **Short text.** Say what something is or does. Leave out what the screen already shows.
- **The address is the state.** Search, filters, order, page size and page number are in the address, so back, reload and shared links work.
- **Everyone can use it.** Keyboard, screen reader names, contrast and reduced motion are part of each change.

## Tokens

Colors, radius and fonts are defined once in `src/app/globals.css`. Use the names (`bg-muted`, `text-muted-foreground`), never raw colors. Light and dark follow the system setting.

- **Color:** neutral grays. Fril Blue `#1186CE` and Fril Yellow `#FFCD49` appear only in the wordmark, `public/frilassets.svg`. It follows the other FrilLab products: the second word changes to "Lab" and back once, and stays still with reduced motion. Red is only for errors and destructive actions.
- **Icon:** `public/favicon.svg` is the box from the FrilLens icon without its scan frame, because FrilLens finds what FrilAssets holds.
- **Shape:** one radius scale from 8 px. Borders separate things. Shadows are not used for decoration.
- **Type:** system fonts, including Korean and Japanese.
- **Size:** main controls are at least 40 px high.

## Components

- Add shadcn/ui components to `src/components/ui/` only when a screen needs them. Icons come from Lucide.
- Selects are native, because they work best on phones.
- Pages render on the server. Only small interactive parts use `"use client"`. Three.js loads when a visitor opens a 3D view.
- In the catalog, asset types are a side column. On phones they are in the filter sheet with the other filters.
- Cards show the preview, name, type and format. Cut-outs and vector artwork stay whole; photos and renders fill the tile.

## Text and languages

All visitor text is in `src/lib/i18n/`. English is written first, then Korean and Japanese. The language menu is in the header, and in the menu on phones. Translated collection names are there too, by collection ID. Long names must wrap or shorten without breaking the layout.

## Before finishing

Look at the changed screens at 360 px and 1280 px, in light and dark, with the keyboard, and with no assets, one asset and many.
