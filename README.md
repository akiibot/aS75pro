# aS75pro (S75 Studio)

A fast, dark configurator for the **AULA S75 Pro** keyboard that runs in your browser and installs like an app. An unofficial alternative to the official software, with no account and no driver.

## Use it online

**https://akiibot.github.io/aS75pro/**

Open it in Chrome or Edge, close AULA's software, and click **Connect keyboard**. Nothing to build. To keep it as an app, click **Install app**. Your setup is saved in your own browser.

![Lighting page](docs/screenshots/lighting.jpg)

*Screenshots use the built-in demo keyboard.*

> **Unofficial.** Not made or endorsed by AULA. It writes settings to your keyboard using reverse-engineered commands. Use it at your own risk.

## What you need

The online version only needs the keyboard and Chrome or Edge. To run it yourself you also need Node.js and Git.

- An AULA S75 Pro, connected by USB cable or its 2.4 GHz receiver (Bluetooth is not supported)
- Chrome or Edge on a computer
- [Node.js](https://nodejs.org) 22.12 or newer, to build the app
- [Git](https://git-scm.com), or download the ZIP from the green **Code** button

## Run it yourself

```
git clone https://github.com/akiibot/aS75pro.git
cd aS75pro
npm install
npm run build
npm run preview
```

1. Open **http://localhost:5175** in Chrome or Edge.
2. Click **Install app** in the sidebar. If your browser doesn't offer it, use its menu: Chrome **⋮ → Cast, save and share → Install page as app**, Edge **⋯ → Apps → Install this site as an app**.
3. Open **S75 Studio** from your Start menu or app launcher. You can now stop the server.

**To update:** `git pull`, `npm install`, `npm run build`, `npm run preview`, then open the app, close it and open it again.

## First use

1. Close AULA's software.
2. Click **Connect keyboard** and pick your keyboard or receiver.
3. Try **Lighting** first.

The keyboard can't report its lighting effect, key mappings, macros or settings. The app starts from defaults, and applying a key layer or the macro list **replaces** what is on the keyboard. Use **Settings → Export to file** to back up your setup.

## Features

### Lighting
20 built-in effects with colour, brightness, speed and direction, plus an animated on-screen preview (approximate).

### Per-key colours
Click or drag to paint. Over USB you can also load the colours currently on the keyboard.

![Per-key page](docs/screenshots/per-key.jpg)

### Key remapping
Base and Fn layers: keys and shortcuts, media controls, mouse actions, macros, or disabled.

![Keys page](docs/screenshots/keys.jpg)

### Macros
Record, edit and bind sequences.

![Macros page](docs/screenshots/macros.jpg)

### Screen
Fit, rotate and upload pictures or GIFs to the built-in display (USB only).

![Screen page](docs/screenshots/screen.jpg)

### Also
Key tester, clock sync, Windows-key / Alt+F4 / Alt+Tab lock, sleep time, key response level, battery level over 2.4 GHz, profile export and import, works offline once installed.

## What has been tested

Tested by the author on one S75 Pro, on Windows. Other firmware versions may behave differently.

| Feature | Status |
|---|---|
| Lighting, per-key colours, clock, screen picture, base-layer remap, macros (USB) | Works |
| 2.4 GHz wireless | Works in a basic check; not every feature was tried |
| Settings page options, Fn layer, animated GIF upload | Not yet tested |
| Side and bottom light On/Off buttons | Did not work on the test keyboard |

For the side and bottom lights, use the keyboard: Fn + Right Shift (effect), Fn + / (colour, in effect 3), Fn + Right Alt (brightness), Fn + Right Ctrl (speed). Top light bar: Fn + Z.

## Future plans

Ideas, not promises:

- [x] A hosted version, so there is nothing to build
- [ ] Fix the side and bottom light controls
- [ ] Multiple named profiles with quick switching
- [ ] Music and screen-reactive lighting (USB)
- [ ] Ready-made screen animations
- [ ] Testing on macOS, Linux and more firmware versions

Found a bug or tried it on your keyboard? Please open an issue.

## Development

`npm run dev` starts the app at http://localhost:5175. Use **Try demo** to work without a keyboard.

## Credits and license

The keyboard protocol code in `src/lib` is adapted from [aula-s75-pro-web-driver](https://github.com/tahmidxp96/aula-s75-pro-web-driver) by tahmidxp96 (MIT or 0BSD, see `src/lib/LICENSE-*`), which builds on community reverse engineering including [open-aula](https://github.com/paulcoding810/open-aula) and [aula-s75-macos](https://github.com/euriconicacio/aula-s75-macos). The interface in this repository is MIT licensed, see [LICENSE](LICENSE). Built with AI assistance.

AULA and S75 Pro are trademarks of their owners.
