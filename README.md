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
| `darkroom/`, `film-roll/`, `photo-booth/`, `vintage-portraits/`, `depth-motion/`, `spatial-studio/` | The separate pages. Each is only a head and a list of scripts |
| `rooms/kit.js` | Shared by those pages: page shell, controls, uploads, preview clock, MP4 and see-through WebM export |
| `rooms/darkroom.js` | Darkroom: a close-up of the print under the developer, how it comes up, its controls |
| `rooms/film-roll.js` | Film Roll: the strip, the metal gate, how the film advances, its controls |
| `rooms/prints.js` | Photo Booth and Vintage Portraits: photographic paper, mounts, tables, light, and the camera |
| `rooms/photo-booth.js` | Photo Booth: the strip, its movements, its controls |
| `rooms/vintage-portraits.js` | Vintage Portraits: the print and its mount, six styles, ageing, its movements and controls |
| `rooms/depth/engine.js` | Depth Motion: the 3D engine. Cards, light, shadows, floor and the finishing pass |
| `rooms/depth/motions.js` | Depth Motion: the 32 movements, pacing, and how a video begins and ends |
| `rooms/depth/cards.js` | Depth Motion: the ten card styles and the backs |
| `rooms/depth/depth-motion.js`, `depth.css` | Depth Motion: settings, photos, controls, saving |
| `rooms/spatial/shapes.js` | Spatial Studio: the 59 charms, their colours and materials |
| `rooms/spatial/worker.js`, `depth.js`, `brain/` | Spatial Studio: finds the depth of a photo, cuts it into layers and paints in what was hidden. Models and licences in `brain/CREDITS.md` |
| `rooms/spatial/engine.js` | Spatial Studio: the 3D engine for layers, charms, light and shadow |
| `rooms/spatial/moves.js`, `scene.js` | Spatial Studio: the 32 camera moves, and one moment of the scene |
| `rooms/spatial/decorate.js`, `spatial-studio.js`, `spatial.css` | Spatial Studio: decorating by hand and automatically, panels, saving |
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

## Depth Motion

A small WebGL 2 engine written for this page, with no library. Every photo is a solid card with a front, a back and an edge, drawn from one shared mesh. The main editor never loads any of it.

- **A movement** is an entry in `MOTIONS`: `count` (how many cards), `pose` (where one card is), `camera`, its `knobs`, and a suggested look. `pose` and `camera` take `p`, the rounds so far. Every movement looks the same at each whole number, so loops join without a jump. To add one, add an entry. The library, search, moving thumbnail and sliders follow by themselves.
- **One moment** is `scene(t)` in `depth-motion.js`. The preview and the video both call it, so timing never depends on the device.
- **Motion blur** is the average of 12 moments while the shutter is open (5 in the preview). Background blur, grain and the rest are one finishing pass, and stay off green and see-through backgrounds.
- **Shadows on the floor** come from the main light, plus a view from under the floor that darkens where a card nearly touches.

## Spatial Studio

One photo becomes a scene with real depth, and 3D decorations stand in it. The main editor never loads any of it.

- **Depth** is worked out on the device by two small models in `brain/`, in a worker (`worker.js`). They are fetched when someone adds a photo (about 27 MB packed, 46 MB unpacked, then kept in the browser's cache) and nothing is uploaded. The photo is cut where something near stands in front of something far, up to two cuts, and the hidden background is painted in from its surroundings. If the models can't run, a simple guess takes over and the page says so.
- **The scene** pushes every point of the photo along its own line of sight, so from the front it looks exactly like the photo. Charms are placed the same way, with a real distance `d`, so one put behind the subject is hidden by it and moves less.
- **A charm** is an entry in `CHARMS`: a solid described by distance (or a ready mesh), a colour and a material. To add one, add an entry. The library, thumbnails and exports follow by themselves.
- **A camera move** is an entry in `JOURNEYS`: `at(u, k)` says where the camera is at one point of the journey. `round` moves come back by themselves. The others close their loop with a soft dissolve.
- **One moment** is `scene(t)`. The preview and the video both call it.

There is nothing to build. Serve the folder (`python3 -m http.server`) and open `/spatial-studio/`.
