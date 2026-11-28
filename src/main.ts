import { device } from "@shared/device";
import type { DisplayDrawParams } from "@busy-app/busy-lib";
import manifest from "./appmeta/manifest.json";
import { MDI_ICONS } from "./mdi-icons";

const APP = manifest.id;
const STORAGE_KEY = "scenes.v1";
/** Rows shown on the back display. */
const BACK_ROWS = 5;
/** How long the result of an activation stays on screen. */
const FLASH_MS = 1800;

type Element = NonNullable<DisplayDrawParams["elements"]>[number];

const WHITE = "#FFFFFFFF";
const MUTED = "#B4BED2FF";
const OK_GREEN = "#28D778FF";
const ERR_RED = "#FF3B30FF";
const ACCENT = "#18BCF2FF";

interface Scene {
  id: string;
  name: string;
  /** HA icon name without the "mdi:" prefix, e.g. "sofa". */
  icon: string;
}

/** HA shows `mdi:palette` for a scene that has no icon of its own. */
const DEFAULT_ICON = "palette";

/** The scene's own HA icon ("mdi:sofa" -> "sofa"), or HA's default for scenes. */
function iconFor(haIcon: unknown): string {
  if (typeof haIcon !== "string" || !haIcon) return DEFAULT_ICON;
  return haIcon.replace(/^mdi:/, "").toLowerCase();
}

/** An image shipped inside the app: `mdi_<name>` / `mdi_color_<name>` for the core icons, `ha` for the Home Assistant logo. */
function bundledIcon(file: string): Element {
  return { id: "sc_icon", type: "image", path: `images/${file}.png`, x: 1, y: 0, z_index: 1 };
}

/**
 * The scene's icon: the pixel version fetched from the icon library (state.xpm) if there is one, else the version
 * shipped inside the app when it is one of the core icons, else the palette (until the fetch has arrived or when
 * nothing has the icon).
 */
function iconElement(s: State, icon: string | undefined, pack: string): Element {
  if (icon === undefined) return bundledIcon("ha");
  // The shipped icons come white (standard pack) or coloured (color pack).
  const shipped = (name: string): Element =>
    bundledIcon(`mdi_${pack === DEFAULT_PACK ? "" : "color_"}${name.replace(/-/g, "_")}`);
  // A fetched icon wins: with a custom pack even the shipped icons are fetched.
  const xpm = s.xpm[icon];
  if (xpm) return { id: "sc_icon", type: "xpmbitmap", data: xpm, x: 1, y: 0, z_index: 1 };
  return shipped(MDI_ICONS.has(icon) ? icon : DEFAULT_ICON);
}

/** The icon library, served by GitHub Pages from the public repository of this app. */
const ICON_BASE = "https://ruffledgoose.github.io/busybar-scenes/icons";

/** The pack that has every icon: all other packs fall back to it, and it is used when the setting is missing. */
const DEFAULT_PACK = "standard";

/** Fetches `<folder>/<icon>.xpm`: a small XPM text file. Rejects when it is missing or not an XPM. */
async function fetchXpm(folder: string, icon: string): Promise<string> {
  const res = await fetch(`${folder}/${encodeURIComponent(icon)}.xpm`);
  if (!res.ok) throw new Error(`icon ${folder}/${icon}: ${res.status}`);
  const text = await res.text();
  if (!text.startsWith("! XPM2") || text.length > 4096) throw new Error(`icon ${folder}/${icon}: not an XPM`);
  return text;
}

/**
 * Fetches one icon. The folder comes from the "custom icon pack URL" setting when that is filled in, else from
 * the chosen pack of our library. An icon that folder does not have comes from our standard pack, which has them
 * all (the shipped icons need no fallback: the app has them). Rejects when nothing has it.
 */
async function fetchIcon(cfg: Config, icon: string): Promise<string> {
  const standard = `${ICON_BASE}/${DEFAULT_PACK}`;
  const folder = cfg.iconUrl || `${ICON_BASE}/${cfg.iconPack}`;
  if (folder === standard) return fetchXpm(standard, icon);
  try {
    return await fetchXpm(folder, icon);
  } catch (err) {
    if (MDI_ICONS.has(icon)) throw err;
    return fetchXpm(standard, icon);
  }
}

interface Config {
  url: string;
  token: string;
  label: string;
  /** Icon pack: a folder of the library. */
  iconPack: string;
  /** Folder of a custom icon pack, without a trailing slash; empty when the pack above is used. */
  iconUrl: string;
}

/** Persisted: last known scene list (instant start) and how often each scene was used. */
interface Stored {
  scenes: Scene[];
  uses: Record<string, number>;
}

interface State {
  scenes: Scene[];
  uses: Record<string, number>;
  selected: number;
  loading: boolean;
  /** Short message shown instead of the scene name, with its color. */
  flash: { text: string; color: string } | null;
  /** Persistent problem (no settings, network); shown when the list is empty. */
  error: string | null;
  /** Icon pack of the settings; the standard pack until the settings are read. */
  pack: string;
  /** Icons fetched from the library this run: name -> XPM text, "" when the fetch failed (not retried until a sync). */
  xpm: Record<string, string>;
}

function report(err: unknown): void {
  console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
}

/** Bitmap fonts are ASCII-only. */
function toAscii(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/Ä/g, "Ae")
    .replace(/Ö/g, "Oe")
    .replace(/Ü/g, "Ue")
    .replace(/ß/g, "ss")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
}

function loadStored(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { scenes: [], uses: {} };
    const p = JSON.parse(raw) as Partial<Stored>;
    const scenes = Array.isArray(p.scenes)
      ? p.scenes
          .filter((s) => !!s && typeof s.id === "string" && typeof s.name === "string")
          .map((s) => ({ id: s.id, name: s.name, icon: typeof s.icon === "string" ? s.icon : DEFAULT_ICON }))
      : [];
    const uses = p.uses && typeof p.uses === "object" ? p.uses : {};
    return { scenes, uses };
  } catch (err) {
    report(err);
    return { scenes: [], uses: {} };
  }
}

function saveStored(s: State): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ scenes: s.scenes, uses: s.uses }));
  } catch (err) {
    report(err);
  }
}

/** Most used first, then alphabetical. */
function sortScenes(scenes: Scene[], uses: Record<string, number>): Scene[] {
  return scenes.slice().sort((a, b) => {
    const d = (uses[b.id] ?? 0) - (uses[a.id] ?? 0);
    if (d !== 0) return d;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
}

async function readConfig(): Promise<Config> {
  const doc = await device.AppsSettingsGet({ app_id: APP });
  const values = ((doc as { values?: Record<string, unknown> } | null)?.values ?? {}) as Record<string, unknown>;
  const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
  return {
    url: str(values.ha_url).replace(/\/+$/, ""),
    token: str(values.ha_token),
    label: str(values.label).toLowerCase(),
    iconPack: /^[a-z0-9_-]+$/.test(str(values.icon_pack)) ? str(values.icon_pack) : DEFAULT_PACK,
    iconUrl: /^https?:\/\//.test(str(values.icon_url)) ? str(values.icon_url).replace(/\/+$/, "") : "",
  };
}

function authHeaders(cfg: Config): Record<string, string> {
  return { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" };
}

/**
 * Asks Home Assistant for the scenes, filtered by label (labels are not part of /api/states,
 * so a template is rendered server-side). The label "*" (or "all", or empty) returns every scene.
 */
async function fetchScenes(cfg: Config): Promise<Scene[]> {
  // HA label ids are slugs: lowercase, underscores.
  const all = cfg.label === "*" || cfg.label === "all";
  const slug = all ? "" : cfg.label.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const source = slug ? `label_entities('${slug}')` : "states.scene | map(attribute='entity_id') | list";
  const template =
    `[{% for e in ${source} if e.startswith('scene.') %}` +
    `{"id":{{ e | tojson }},"n":{{ (state_attr(e,'friendly_name') or e) | tojson }},"i":{{ state_attr(e,'icon') | tojson }}}` +
    `{{ "," if not loop.last }}{% endfor %}]`;
  const res = await fetch(`${cfg.url}/api/template`, {
    method: "POST",
    headers: authHeaders(cfg),
    body: JSON.stringify({ template }),
  });
  if (res.status === 401) throw new Error("auth");
  if (!res.ok) throw new Error(`template ${res.status}`);
  const parsed = JSON.parse(await res.text()) as unknown;
  if (!Array.isArray(parsed)) throw new Error("template: not a list");
  const out: Scene[] = [];
  for (const item of parsed) {
    const o = item as { id?: unknown; n?: unknown; i?: unknown };
    if (typeof o.id !== "string") continue;
    out.push({ id: o.id, name: toAscii(o.n) || o.id, icon: iconFor(o.i) });
  }
  return out;
}

async function activate(cfg: Config, id: string): Promise<void> {
  const res = await fetch(`${cfg.url}/api/services/scene/turn_on`, {
    method: "POST",
    headers: authHeaders(cfg),
    body: JSON.stringify({ entity_id: id }),
  });
  if (res.status === 401) throw new Error("auth");
  if (!res.ok) throw new Error(`activate ${res.status}`);
}

function buildFrame(s: State): Element[] {
  const n = s.scenes.length;
  const cur = n > 0 ? s.scenes[s.selected] : undefined;

  let title: string;
  let titleColor = WHITE;
  let sub: string;
  let subColor = MUTED;

  if (s.flash) {
    title = s.flash.text;
    titleColor = s.flash.color;
    sub = cur ? cur.name : "";
  } else if (cur) {
    title = cur.name;
    sub = `${s.selected + 1}/${n}`;
    if (s.loading) sub += " SYNC";
  } else if (s.loading) {
    title = "LOADING";
    sub = "HOME ASSISTANT";
  } else {
    title = s.error ?? "NO SCENES";
    titleColor = s.error ? ERR_RED : WHITE;
    sub = s.error ? "CHECK SETTINGS" : "ADD LABEL IN HA";
  }

  const els: Element[] = [
    iconElement(s, cur?.icon, s.pack),
    {
      id: "sc_title",
      type: "text",
      text: title,
      font: "small",
      color: titleColor,
      align: "top_left",
      x: 20,
      y: 0,
      width: 52,
      scroll_rate: 900,
      scroll_start_delay: 700,
      scroll_repeat_delay: 1200,
      z_index: 2,
    },
    {
      id: "sc_sub",
      type: "text",
      text: sub,
      font: "small",
      color: subColor,
      align: "top_left",
      x: 20,
      y: 7,
      width: 52,
      z_index: 2,
    },
    {
      id: "bk_title",
      type: "text",
      display: "back",
      text: "SCENES",
      font: "small",
      color: WHITE,
      align: "top_left",
      x: 4,
      y: 3,
    },
    {
      id: "bk_hint",
      type: "text",
      display: "back",
      text: "OK: GO  START: SYNC  BACK: EXIT",
      font: "small",
      color: WHITE,
      align: "bottom_left",
      x: 4,
      y: 76,
    },
  ];

  // Back display: a window of BACK_ROWS scenes around the selection.
  const start = Math.max(0, Math.min(s.selected - 2, n - BACK_ROWS));
  for (let i = 0; i < BACK_ROWS; i++) {
    const idx = start + i;
    const scene = s.scenes[idx];
    const selected = idx === s.selected;
    els.push({
      id: `bk_row_${i}`,
      type: "text",
      display: "back",
      text: scene ? `${selected ? ">" : " "} ${scene.name.slice(0, 22)}` : "",
      font: "small",
      color: selected ? ACCENT : WHITE,
      align: "top_left",
      x: 4,
      y: 16 + i * 10,
    });
  }

  return els;
}

function main(): void {
  const stored = loadStored();
  const state: State = {
    scenes: sortScenes(stored.scenes, stored.uses),
    uses: stored.uses,
    selected: 0,
    loading: true,
    flash: null,
    error: null,
    xpm: {},
    pack: DEFAULT_PACK,
  };
  let stopped = false;
  let drawing = false;
  let dirty = false;
  let flashTimer: ReturnType<typeof setTimeout> | null = null;
  let iconTimer: ReturnType<typeof setTimeout> | null = null;
  let iconInFlight = false;
  /** Type of the icon element last drawn. */
  let iconKind: string | null = null;
  let cfg: Config | null = null;

  // At most one display request in flight; changes made meanwhile are drawn right after.
  const draw = (): void => {
    if (stopped) return;
    if (drawing) {
      dirty = true;
      return;
    }
    drawing = true;
    dirty = false;
    const elements = buildFrame(state);
    // The bar refuses an element whose type changes under the same id (image <-> xpmbitmap), so the icon
    // changing between a shipped and a fetched one clears the screen first.
    const kind = elements[0].type;
    const clear = iconKind !== null && iconKind !== kind;
    iconKind = kind;
    void (clear ? device.DisplayClear({ application_name: APP }).catch(report) : Promise.resolve())
      .then(() => device.DisplayDraw({ application_name: APP, priority: 50, elements }))
      .catch(report)
      .then(() => {
        drawing = false;
        if (dirty) draw();
      });
  };

  const flash = (text: string, color: string): void => {
    state.flash = { text, color };
    if (flashTimer !== null) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      flashTimer = null;
      state.flash = null;
      draw();
    }, FLASH_MS);
    draw();
  };

  /**
   * Fetches the selected scene's icon when it is neither shipped nor fetched yet. Waits a moment so that
   * turning the dial through the list does not send a request per click, and runs one request at a time.
   */
  const ensureIcon = (): void => {
    if (stopped) return;
    const icon = state.scenes[state.selected]?.icon;
    if (!icon || !cfg || (MDI_ICONS.has(icon) && !cfg.iconUrl) || state.xpm[icon] !== undefined) return;
    if (iconTimer !== null) clearTimeout(iconTimer);
    iconTimer = setTimeout(() => {
      iconTimer = null;
      const current = state.scenes[state.selected]?.icon;
      if (stopped || !cfg || !current || (MDI_ICONS.has(current) && !cfg.iconUrl) || state.xpm[current] !== undefined) return;
      if (iconInFlight) {
        ensureIcon();
        return;
      }
      iconInFlight = true;
      void fetchIcon(cfg, current)
        .then((xpm) => {
          state.xpm[current] = xpm;
        })
        .catch((err: unknown) => {
          report(err);
          state.xpm[current] = "";
        })
        .then(() => {
          iconInFlight = false;
          if (stopped) return;
          draw();
          ensureIcon();
        });
    }, 250);
  };

  const explain = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "auth") return "BAD TOKEN";
    if (msg === "no-config") return "NO URL/TOKEN";
    return "NET ERR";
  };

  const loadConfig = async (): Promise<Config> => {
    const c = await readConfig();
    if (!c.url || !c.token) throw new Error("no-config");
    // Another pack or folder: what was fetched so far belongs to the old one.
    if (cfg && (cfg.iconPack !== c.iconPack || cfg.iconUrl !== c.iconUrl)) state.xpm = {};
    state.pack = c.iconPack;
    cfg = c;
    return c;
  };

  /** Fetches the scene list; keeps the selection on the same scene when it is still there. */
  const refresh = (): void => {
    if (stopped) return;
    state.loading = true;
    draw();
    void loadConfig()
      .then((c) => fetchScenes(c))
      .then((scenes) => {
        if (stopped) return;
        const keepId = state.scenes[state.selected]?.id;
        state.scenes = sortScenes(scenes, state.uses);
        const at = keepId ? state.scenes.findIndex((x) => x.id === keepId) : -1;
        state.selected = at >= 0 ? at : 0;
        state.error = null;
        for (const k of Object.keys(state.xpm)) if (state.xpm[k] === "") delete state.xpm[k];
        saveStored(state);
      })
      .catch((err: unknown) => {
        if (stopped) return;
        report(err);
        state.error = explain(err);
      })
      .then(() => {
        state.loading = false;
        draw();
        ensureIcon();
      });
  };

  const go = (): void => {
    const scene = state.scenes[state.selected];
    if (!scene || stopped) return;
    const run = cfg ? Promise.resolve(cfg) : loadConfig();
    void run
      .then((c) => activate(c, scene.id))
      .then(() => {
        state.uses[scene.id] = (state.uses[scene.id] ?? 0) + 1;
        // Re-sorting happens on the next launch or sync, so the list does not jump under the dial.
        saveStored(state);
        flash("OK", OK_GREEN);
      })
      .catch((err: unknown) => {
        report(err);
        flash(explain(err), ERR_RED);
      });
  };

  const quit = (): void => {
    if (stopped) return;
    stopped = true;
    if (flashTimer !== null) clearTimeout(flashTimer);
    if (iconTimer !== null) clearTimeout(iconTimer);
    void device.DisplayClear({ application_name: APP }).catch(report);
    setTimeout(unbind, 0);
  };

  const unbind = listen("input", (event) => {
    if (stopped) return;
    const n = state.scenes.length;
    if (event.key === "encoder") {
      if (n > 1) {
        state.selected = (state.selected + event.delta + n) % n;
        draw();
        ensureIcon();
      }
    } else if (event.key === "ok" && event.action === "short") {
      go();
    } else if (event.key === "start" && event.action === "short") {
      refresh();
    } else if (event.key === "back" && event.action === "short") {
      quit();
    }
  });

  draw();
  refresh();
}

main();
