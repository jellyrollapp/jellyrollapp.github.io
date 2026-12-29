# Jellyroll

Turn photos or a short clip into glossy paper prints you can throw around, then save it as a video.

Made by [@jellyfees](https://www.instagram.com/jellyfees/).

Everything runs in the browser, and photos and clips never leave the device. Fonts load from Google Fonts. Exporting needs a current Chrome, Edge or Safari.

No build step: open `index.html`, or serve the folder.

| File | What it holds |
| --- | --- |
| `index.html` | The page, the front page and the logo |
| `style.css` | Design tokens first, then shared pieces, then each part of the screen |
| `app.js` | Settings, controls, prints and export |
| `proofs.js` | Live pictures for the front page, moves, papers and film looks |
| `gl.js` | WebGL film and prints |
| `motion.js` | Movement and ready-made moves |
| `media.js` | Sample pictures, sounds and the MP4 writer |
| `darkroom/`, `film-roll/`, `photo-booth/`, `vintage-portraits/` | The separate pages. Each is only a head and a list of scripts |
| `rooms/kit.js` | Shared by those pages: page shell, controls, uploads, preview clock, MP4 and see-through WebM export |
| `rooms/darkroom.js` | Darkroom: a close-up of the print under the developer, how it comes up, its controls |
| `rooms/film-roll.js` | Film Roll: the strip, the metal gate, how the film advances, its controls |
| `rooms/prints.js` | Photo Booth and Vintage Portraits: photographic paper, mounts, tables, light, and the camera |
| `rooms/photo-booth.js` | Photo Booth: the strip, its movements, its controls |
| `rooms/vintage-portraits.js` | Vintage Portraits: the print and its mount, six styles, ageing, its movements and controls |
| `rooms/surfaces/` | Photographed table surfaces |
| `rooms/home.js`, `rooms/home/` | The moving cards for those pages on the front page |
| `rooms/samples/` | Sample photographs for those pages, with credits and licences in `CREDITS.md` |
| `rooms/rooms.css`, `rooms/links.css` | Styles for those pages, and for the links to them |
| `brand/` | Wordmark, mark, app icons and the social picture |

## Look and feel

- **Logo:** the "o" is a roll of film seen from the end, with its leader running out along the line. The roll on its own is the small version and the app icon.
- **Type:** Dela Gothic One for the name and headings, Instrument Sans for everything else. The other fonts are only for words people put in their videos.
- **Colour:** paper and ink, with tomato for the main action and for marking what is chosen. Each format has its own colour (Pile violet, Fan lime, Clip blue). A new format needs a colour in `style.css` and `FIELDS`, and an entry in `FORMATS`.


## Darkroom and Film Roll

These are separate pages with their own state and drawing code. They read `style.css`, `motion.js` and `media.js` but the main editor never loads them, so a fault there can't reach Pile, Fan or Clip.

Each page draws any moment of its animation from the time alone (`sceneAt(t)` in Darkroom, `along(t)` in Film Roll). The preview and the video call the same function, so a video comes out the same on a slow or fast device. Film Roll measures everything in millimetres of real 35mm film. The gate and the camera's inside are traced as solid objects once, then kept as pictures, because they never move.

See-through video is a WebM with two streams, colour and transparency, because MP4 can't hold transparency. Chrome and Edge can make it. MOV with transparency isn't offered: browsers can't encode it.

## Photo Booth and Vintage Portraits

Both describe a print in inches (`strip()`, `print_()`) and hand it to `rooms/prints.js`. That works in two steps. The first shader makes the flat face of the print: tones, paper, grain, fading, dust and wear. It runs only when something about the print changes. The second lays that face on a curled sheet or a mount, on a table, under a window. It runs for every frame, and takes only the time (`sceneAt(t)`).

A portrait is only toned, lit and nudged as a flat picture. Nothing redraws a face, and nothing is sent anywhere. The camera starts only when someone opens it, and stops when they close it, leave the page or switch away.
