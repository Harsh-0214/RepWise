# RepWise design system

How the app looks, and why. All of it is plain CSS (no Tailwind, no UI library), so every rule
here maps to a line you can point at in `web/src/app/globals.css`.

![Logo](design/logo.png)

## Brand

- **Mark:** an "R" built from gym kit. The stem is a barbell, the bowl is a weight plate (with
  its center hole). Hand-drawn SVG on a 64×64 grid: `web/public/brand/mark.svg`, and as a React
  component in `web/src/components/Logo.tsx`.
- **Wordmark:** "rep**wise**" in Archivo ExtraBold, stretched to 125% width, "wise" in the brand color.
- **Brand color "volt":** `#D4FF3A` on near-black `#0B0D0C`. High contrast that reads in a dim gym.
  On light backgrounds volt is too pale for text, so text and lines use a deep lime `#4A7A00`
  (`--accent-ink`) while fills keep volt (`--accent`).

## Icons and share images (all generated once, committed as files)

| File | Used for |
|---|---|
| `web/src/app/icon.svg` | Browser tab icon (sharp at any size) |
| `web/src/app/favicon.ico` | Older browsers (16, 32 and 48 px inside one file) |
| `web/src/app/apple-icon.png` | iPhone home screen (180 px, square, iOS rounds the corners) |
| `web/public/icons/icon-192.png`, `icon-512.png` | Android and install prompts (from `manifest.ts`) |
| `web/public/icons/maskable-512.png` | Android adaptive icon: extra padding so it can be cut to a circle |
| `web/src/app/opengraph-image.png`, `twitter-image.png` | The preview card when a link is shared |

They were rendered from the SVG source with a headless browser, so no paid design tool was used.
Next.js picks these files up by name and adds the right `<link>` and `<meta>` tags.

## Tokens (CSS variables in `globals.css`)

- **Color:** `--bg`, `--surface`, `--surface-2`, `--border`, `--text`, `--muted`, `--accent`,
  `--accent-ink`, `--on-accent`, `--danger`, and `--ember`, a warm orange used only for streaks
  and personal records so they feel earned. Dark is the default; a `prefers-color-scheme: light`
  block swaps the values, so components never mention a theme.
- **Type:** one variable font, Archivo, loaded with `next/font` (self-hosted at build time).
  Its width axis gives wide, heavy headings (`font-stretch: 125%`) and normal body text.
  Numbers use `tabular-nums` so weights and timers don't jiggle as they change.
- **Space:** a 4 px grid (`--space-1` … `--space-6`). **Shape:** radii 10, 16 and 22 px.
- **Touch:** `--tap: 48px` minimum for anything you press. The set-entry steppers are 64 px tall,
  because you use them between sets with chalky or sweaty hands.
- **Motion:** 120 ms for presses, 240 ms for things entering, one ease-out curve. Pages fade up,
  new sets pop in, buttons press in slightly. Everything turns off for people who set
  "reduce motion" on their phone.

- **Texture:** `--grain` (an SVG noise filter laid over the whole page at 5% opacity, so flat
  color feels tactile) and `--knurl` (a fine crosshatch like the grip on a barbell, used on the
  volt hero cards, the landing ticker and the final call to action).

## Layout

- **Phones:** one column, bottom tab bar.
- **Laptops (1024 px and up):** a fixed sidebar on the left (`Sidebar.tsx`) with the Start
  workout button, grouped links (Train, Track) and the profile at the bottom. Pages widen to
  76rem. Pages marked `page-wide` (Progress, Health, History, Coach) become a two-column board;
  anything marked `span-all` stretches across. Focus screens (`page-narrow`: workout logging,
  settings, templates) stay at a readable 46rem.
- **Home dashboard:** a bento grid of cards: the volt "Up next" card (two columns), the streak
  and activity grid, this week's numbers against last week, recent records and the last workout.
- **Landing page:** full width, its own sticky top bar, a hero with two tilted phone mockups
  (real screenshots in `web/public/landing/`) and floating labels, a scrolling ticker of lift
  names, a feature bento with small live mock-ups drawn in CSS and SVG, three numbered steps, a
  privacy band, a final call to action and a footer.

## Illustrations

`web/src/components/Illustrations.tsx` holds a weight plate, a loaded barbell and a trophy, drawn
in the same stroke style as the logo and colored with `currentColor`. They appear in the hero
cards and in empty states ("No records yet", "Nothing logged yet") so a new account isn't a wall
of blank boxes.

## Patterns

- **Staggered entry:** cards in a `.rise` container fade up one after another (60 ms apart).
- **Micro-interactions:** cards lift 2 px under a mouse, arrows slide on hover, the streak flame
  flickers, the plate on the hero card turns slowly, and the active sidebar link grows a volt
  marker.
- **Bottom tab bar** with icons, frosted glass background, and a volt pill behind the active tab.
- **Eyebrow + big heading** at the top of every page (small uppercase label in volt, then the title).
- **One volt action per screen** (Start a workout, Log set, Finish), everything else is neutral.
- **Skeleton blocks** instead of "Loading…" text, so the layout doesn't jump.
- **Charts** are hand-drawn SVG (`web/src/components/charts/`) using the same tokens.
