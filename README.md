# AR Fireworks

**Try it: https://elsamuko.github.io/ar-fireworks/**

Fireworks over your phone's camera picture, in the browser. For iPhone and Android.
Plain WebGL 2 and Web Audio: no dependencies, no build step.

![Three phone screens: several shells, an otter and the end of the finale](screenshots/ar-fireworks.jpg)

## Draw your own

Tap the pencil and draw on the sky, with as many strokes as you like. Shortly after you lift
your finger, a rocket starts and bursts into your drawing.

## Send an emoji or a shape

Tap the emoji button above Finale and pick one, then tap the sky to launch it.
The globe and the five Platonic solids burst at a random angle.

## Take a photo

The camera button takes a picture of the sky without the controls, to share or save.
Nothing is uploaded.

## Install (optional)

The page works in the browser as it is. Installed, it gets its own icon and window.

- Android, Chrome: Settings > Install as app, or the browser menu
- Android, Firefox: browser menu > Add app to Home screen
- iPhone: Share > Add to Home Screen

After the first visit it also starts without a connection. A new version is loaded in the
background and used from the next start on. New files must be added to the list in `docs/sw.js`.

## Run locally

    python3 serve.py

Open the printed address on a phone in the same Wi-Fi and accept the certificate warning.
Phones only allow the camera and motion sensors on HTTPS pages.

## Measure timing

Add `?debug` to the address to show screen, sensor and camera rates.

## Publish with GitHub Pages

The site is the `docs/` folder. In the repository: Settings > Pages >
Deploy from a branch > `main`, folder `/docs`. Every push to `main` then updates the page.
