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
  `--accent-ink`, `--on-accent`, `--danger`. Dark is the default; a `prefers-color-scheme: light`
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

## Patterns

- **Bottom tab bar** with icons, frosted glass background, and a volt pill behind the active tab.
- **Eyebrow + big heading** at the top of every page (small uppercase label in volt, then the title).
- **One volt action per screen** (Start a workout, Log set, Finish), everything else is neutral.
- **Skeleton blocks** instead of "Loading…" text, so the layout doesn't jump.
- **Charts** are hand-drawn SVG (`web/src/components/charts/`) using the same tokens.
