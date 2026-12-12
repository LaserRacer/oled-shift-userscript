# oled-shift-userscript

A userscript that shifts videos around on Youtube and Nebula to reduce the risk of pillarbox or letterbox burn-in on OLED displays.

When watching 16:9 videos on a "21:9" ultrawide monitor, 21:9 on a 16:9, or 4:3 on both (or any arbitrary mismatched aspect ratios) the video is surrounded by black bars. This script moves the video 1 pixel at a time so the edges of the black bars don't stay in one place and create burn-in.

(This script does nothing if the video fills the player, like 16:9 videos on a 16:9 screen.)

Supported sites: **YouTube** and **Nebula**. Other sites can be added, see [Adding other sites](#adding-other-sites).

There's also [mpv-oled-shift](https://github.com/LaserRacer/mpv-oled-shift) for pixel shifting videos in [mpv](https://mpv.io/)

## Features

- Shifts horizontally (pillarbox) or vertically (letterbox).
- Moves by a single pixel at a time at a fixed pace, so a 4:3 and a 16:9 video drift by the same amount.
- Starts every video at a random position, heading toward the center (can be changed), passes it, then bounces between `-RANGE` and `+RANGE`.
- Never moves the video off-screen. If the black bars are narrower than `RANGE`, it bounces at the screen edge instead. (Set `RANGE = 0` to always bounce between the screen edges.)
- Keeps running while paused.
- Follows window resizes, fullscreen, theater mode and aspect ratio changes.
- Captions move with the video: YouTube's captions and end cards, and Nebula's subtitles.

## Install

1. Install a userscript manager such as [Violentmonkey](https://violentmonkey.github.io/) or [Tampermonkey](https://www.tampermonkey.net/). (only tested with violentmonkey)
2. Create a new script and paste in the contents of `video-oled-shift.user.js`, or open the file with your userscript manager to install it.

## Configuration

Edit the constants at the top of the script:

```js
const RANGE = 100;                    // max px from center. 0 = bounce between the screen edges
const INTERVAL = 30;                  // seconds per 1px step. 0 = static random offset per video
const START_CENTERED = false;         // start every video at center instead of a random offset
const START_RANDOM_DIRECTION = false; // false = first head toward center
const EXTRA_SELECTORS = ['[data-subtitles-container]']; // non-YouTube sites: extra elements to shift with the video
```

| Option                   | Default | Description |
| ------------------------ | ------- | ----------- |
| `RANGE`                  | `100`   | Maximum distance from center in pixels, never goes off-screen if the range is too big. `0` changes direction at the screen edge instead. |
| `INTERVAL`               | `30`    | Seconds between 1-pixel steps. `0` disables dynamic shifting and only picks a new random offset at the start of every video. |
| `START_CENTERED`         | `false` | Start every video at the center instead of a random offset. Don't combine with `INTERVAL = 0`, since nothing would ever move. |
| `START_RANDOM_DIRECTION` | `false` | Pick a random starting direction instead of always starting with shifting towards the center. `yes` might wear oled pixels slightly more evenly over a long time. `no` is less annoying to use because it avoids spending too much time near one side. Always random if `START_CENTERED` is `true`. |
| `EXTRA_SELECTORS`        | Nebula subtitles | CSS selectors for extra elements that should move with the video on sites other than YouTube, such as subtitles the site draws itself. |

One full sweep of the range takes `2 x RANGE x INTERVAL` seconds. With the defaults that is 100 minutes, but OLED wear should average out across multiple videos anyways.

To test how it works, set `INTERVAL = 0.1` and watch a video that has has a different aspect ratio than your display.

## Adding other sites

1. Add a `// @match` line for the site in the script header.
2. Sites other than YouTube use a generic mode: the largest `<video>` on the page is moved directly. A new video is detected when the main `<video>` loads new media.
3. If the site draws its own subtitles or other overlays that should move too, add a CSS selector for them to `EXTRA_SELECTORS`. Prefer stable attributes (like `data-*`) over generated class names such as `css-1b04qqz`, which can change whenever the site is redeployed.

The generic mode assumes the video is centered inside its parent element. If nothing moves on a site, check which ancestor of the `<video>` actually has the black bars. YouTube has its own selectors in the script because its player layout is known.

## How it works

The script keeps the video's position in pixels and, on every step, measures the free space as the player's size minus the picture's size. The picture is shifted with the CSS `translate` property, so it doesn't interfere with the transforms the sites use themselves. A `ResizeObserver` re-measures and re-clamps the position whenever the window, player or video size changes.

- **YouTube:** the video container, caption window and end cards inside `#movie_player` are translated through CSS variables on the player.
- **Other sites:** the `<video>` element is translated directly. The picture size is calculated from the video's resolution and its `object-fit`, and compared against the size of its parent element. `EXTRA_SELECTORS` elements are shifted through a CSS rule using the same variables, so elements created later (like each new subtitle line) are covered too.

## Limitations

- Only the video, captions and the listed extra elements move. Player controls, the seek bar and other overlays stay where they are.
- Browsers throttle timers in background tabs, so the drift only advances while the tab is visible. A hidden tab isn't displaying anything, so this doesn't matter for burn-in.
- The selectors depend on the sites' current markup. If YouTube or Nebula change their players, the script may need updating.
- Only one axis is shifted at a time, whichever has more free space.

## Disclaimer

I've only tested it with Violentmonkey on Firefox for Arch Linux (native) with a 3440x1440 monitor horizontally and a 1440p monitor vertically.

I'm not a developer, this all mostly vibe coded for personal use, since no one else has made something similar AFAIK.
I decided to share it in case other OLED users find it useful, at least it's better than nothing.
