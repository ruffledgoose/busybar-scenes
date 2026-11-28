# Scenes (`dev.ruffledgoose.scenes`)

Home Assistant scene launcher for the BUSY Bar. The dial picks a scene, OK activates it, and the bar shows the icon the scene has in Home Assistant.

- **Filter by label**: only scenes with the Home Assistant label from the settings (default `busybar`) are shown. Give a scene that label in Home Assistant and it appears on the bar, no app change needed. The label `*` shows all scenes.
- **Sorted by usage**: the most used scene is first, so OK alone often suffices. The order updates on the next start or sync.
- **Icons**: each scene shows its Material Design icon (`mdi:...`), as in Home Assistant. A scene without an icon gets `mdi:palette`, which is what Home Assistant shows for it. 33 common icons are built in; every other icon is loaded from the [icon library](#icon-library) when the scene is selected, in the style of the icon pack you chose. Without a network connection it falls back to the palette.
- **Keys**: dial = select, OK = activate, START = sync with Home Assistant, BACK = exit.
- The back display shows a window of the list around the selection.

## Settings (web UI of the bar)

| Field | Meaning |
|---|---|
| Home Assistant URL | e.g. `http://homeassistant.local:8123` or the IP |
| Long-Lived Access Token | Home Assistant profile → Security → Long-lived access tokens |
| Scene label | Home Assistant label id/name, e.g. `busybar`; `*` = all scenes |
| Icon pack | `Standard` or `Color`: the style of the icons |
| Custom icon pack URL | optional: a folder with `<name>.xpm` files that replaces the icon pack above; leave empty to use the icon pack |

## Icon library

[`icons/`](icons) holds all Material Design Icons (about 7,400, plus their old alias names) as 16×16 pixel images, one small `.xpm` text file each, in one folder per icon pack. The repository serves them with GitHub Pages and the app fetches the one it needs from `https://ruffledgoose.github.io/busybar-scenes/icons/<pack>/<name>.xpm`.

| Pack | Contains | Example |
|---|---|---|
| `standard` | **every** icon, in white | `icons/standard/sofa.xpm` |
| `color` | only 33 common scene icons (light bulbs, sofa, TV, bed, moon, sun, coffee, music, power, house and so on), each in a colour of its own | `icons/color/sofa.xpm` |

A pack does not have to be complete: an icon that the chosen pack does not have comes from `standard`, which has them all. In the color pack, rarer icons are therefore white. The 33 colour icons are built into the app, in both variants, so they appear at once and without a network. Only the pack and the icon name are sent; nothing about your Home Assistant leaves your network.

`npm run icons` regenerates the library and the built-in set from [`@mdi/js`](https://github.com/Templarian/MaterialDesign-SVG) (Apache-2.0). The coloured icons are the `COLORED` list in [`scripts/mdi-icons.mjs`](scripts/mdi-icons.mjs); add an icon and its colour there to include it in the color pack. To add a pack, see [CONTRIBUTING.md](CONTRIBUTING.md): you can host a pack yourself and enter its address in *Custom icon pack URL*, or contribute it so it becomes a choice in *Icon pack*.

## Privacy

The Home Assistant address and token are stored in the bar's app settings and are only sent to your Home Assistant. The app makes no other requests, apart from fetching icons from the icon library.

## Build and install

Needs Node 24 and the bar via USB.

```sh
npm install
npm run build && npm run app:install && npm run app:run
```
