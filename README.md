# AR Fireworks

Fireworks over your phone's camera picture, in the browser. For iPhone and Android.
Plain WebGL 2 and Web Audio: no dependencies, no build step.

## Run locally

    python3 serve.py

Open the printed address on a phone in the same Wi-Fi and accept the certificate warning.
Phones only allow the camera and motion sensors on HTTPS pages.

## Measure timing

Add `?debug` to the address to show screen, sensor and camera rates.

## Publish with GitHub Pages

The site is the `docs/` folder. In the repository: Settings > Pages >
Deploy from a branch > `main`, folder `/docs`. Every push to `main` then updates the page.
