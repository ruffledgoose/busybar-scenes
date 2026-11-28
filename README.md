# Scenes (`dev.ruffledgoose.scenes`)

Home Assistant scene launcher for the BUSY Bar. The dial picks a scene, OK activates it, and the bar shows the icon the scene has in Home Assistant.

- **Filter by label**: only scenes with the Home Assistant label from the settings (default `busybar`) are shown. Give a scene that label in Home Assistant and it appears on the bar, no app change needed. The label `*` shows all scenes.
- **Sorted by usage**: the most used scene is first, so OK alone often suffices. The order updates on the next start or sync.
- **Icons**: each scene shows its Material Design icon (`mdi:...`), as in Home Assistant. A scene without an icon gets `mdi:palette`, which is what Home Assistant shows for it. 33 common icons are built in; every other icon is loaded from the [icon library](#icon-library) when the scene is selected, in the style of the icon pack you chose. Without a network connection it falls back to the palette.
- **Keys**: dial = select, OK = activate, START = sync with Home Assistant, BACK = exit.
- The back display shows a window of the list around the selection.

## Setup

You need a Home Assistant that the bar can reach over your network, and about five minutes.

**1. Install the app on the bar.** Use the BUSY app catalog once the app is listed there, or build and install it yourself, see [Build and install](#build-and-install).

**2. Create an access token in Home Assistant.** Open your profile (your name at the bottom of the sidebar), switch to the **Security** tab, scroll to **Long-lived access tokens**, choose **Create token**, give it a name such as `BUSY Bar` and copy it. It is shown only once. The token has the rights of your user. For tighter control create a separate Home Assistant user for the bar and make the token with that user.

**3. Choose the scenes for the bar.** The bar shows the scenes that carry one Home Assistant label, so you do not have to scroll through all of them.

1. In Home Assistant open **Settings → Areas, labels & zones → Labels** and create a label, for example `busybar`.
2. Open **Settings → Devices & services → Entities**, search for `scene.`, select the scenes you want (use the selection mode for several at once) and choose **Add label**. For a single scene you can also open it, then its settings (gear), and pick the label there.
3. Optional: give a scene its own icon in the same settings (**Icon**, for example `mdi:sofa`). Scenes without one get the palette.

If you want every scene, skip the label and enter `*` in the settings below.

**4. Enter the settings on the bar.** Open the bar's web interface in a browser, go to the settings of the Scenes app and fill in:

- **Home Assistant URL**: the address of Home Assistant including the port, for example `http://192.168.1.10:8123`. If `homeassistant.local` does not work on the bar, use the IP address.
- **Long-Lived Access Token**: the token from step 2.
- **Scene label**: the label from step 3 (`busybar` by default). The label's id is its name in lowercase, with spaces as `_`. `*` shows all scenes.

**5. Start the app.** The scenes appear after a moment: turn the dial to pick one and press **OK** to activate it. Press **START** to reload the list after you changed labels or scenes in Home Assistant.

If something is wrong the bar says what:

| Display | Meaning |
|---|---|
| `NO URL/TOKEN` | the Home Assistant URL or the token is empty in the settings |
| `BAD TOKEN` | Home Assistant rejected the token; create a new one |
| `NET ERR` | Home Assistant is not reachable from the bar: check the address, the port and that both are on the same network |
| `NO SCENES` | nothing carries the label; check the label in step 3 or use `*` |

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
