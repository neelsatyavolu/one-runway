// The list on a plane's card: exits from the runway, or places to taxi to and the ways there. Any taxiway not on the list can be pointed at on the airport.
import { CONNECTORS, called, readOut } from './sim/network.ts';
import { type Goal, type Offer, again, offers, through } from './sim/offers.ts';
import type { P2 } from './sim/geom.ts';
import type { Plane } from './sim/plane.ts';
import { type Choice, type Route, routePoints } from './sim/routes.ts';
import type { World } from './sim/world.ts';

export type MenuKind = 'exits' | 'routes';
export interface MenuItem { id: string; title: string; detail: string; figure: string; blocked: string | null; route: Route | null; points: P2[] }
/** A place to join the runway, over the ways there. `note`: how much runway is left from it. */
export interface Tab extends Goal { end: string; note: string; best: boolean; shut: boolean }
export interface Menu {
  kind: MenuKind; plane: string; items: MenuItem[]; on: number;
  tabs: Tab[]; tab: string;
  /** Taxiways the player has pointed at, and the way by them: the last of the items. */
  by: number[];
  /** The way by the taxiway under the pointer. */
  hover: { edge: number; item: MenuItem } | null;
}
/** The first way that is open, or the first of all when none is. */
const firstOpen = (items: readonly MenuItem[]): number => Math.max(0, items.findIndex((i) => !i.blocked));

function exits(w: World, p: Plane): MenuItem[] {
  return w.exits(p, p.hustle ? 2.8 : 2.4).slice(0, 7).map((e) => {
    const c = CONNECTORS[e.id]!, r = w.routeIn(p, e.id), path = c.exits[p.rwy]!.path;
    const by = w.blocks.blocker(`n:H:${e.id}`, p.id) ?? null;
    return {
      id: e.id, title: `Exit ${called(e.id)}`, detail: `${e.need > 1.9 ? 'Hard braking' : e.need > 1.2 ? 'Firm braking' : 'Easy braking'}${r?.crosses ? ', crosses the runway' : ''}${by ? `, ${by} is there` : ''}`,
      figure: `${Math.round((r?.length ?? 0) / 0.3048 / 100) / 10}k ft`, blocked: null, route: r, points: [...path, c.hold, ...(r ? routePoints(r).slice(1) : [])],
    };
  });
}
/** Taxi time to the nearest ten seconds, as minutes and seconds. */
const time = (s: number): string => { const t = Math.max(10, Math.round(s / 10) * 10); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const plural = ['', 'a runway', 'two runways', 'three runways', 'four runways'];
function way(w: World, p: Plane, c: Choice): MenuItem {
  const over = c.route.via.filter((v) => v.startsWith('cross')).length, said = readOut(c.route.via.filter((v) => !v.startsWith('cross')));
  return {
    id: c.id, title: said || 'Straight in', detail: over ? `Crosses ${plural[over] ?? `${over} runways`}` : '', figure: time(c.route.length / 9),
    blocked: p.arrival && p.phase !== 'taxiIn' ? null : w.routeBlocked(p, c.route), route: c.route, points: routePoints(c.route),
  };
}
/** The places to go, the one crews would pick first. */
function tabsOf(w: World, p: Plane, all: readonly Offer[]): Tab[] {
  if (p.arrival) return [];
  const best = w.suggested(p, all.map((o) => o.ways[0]!)) ?? all[0]?.to;
  return all.map((o) => ({ to: o.to, label: o.label, at: o.at, end: w.endAt(o.at!), note: `${(Math.round(w.runwayLeft(o.at!) / 0.3048 / 100) * 100).toLocaleString('en-US')} ft`, best: o.to === best, shut: o.ways.every((c) => w.routeBlocked(p, c.route)) }))
    .sort((a, b) => Number(b.best) - Number(a.best));
}

export function openMenu(kind: MenuKind, w: World, p: Plane): Menu {
  const m: Menu = { kind, plane: p.id, items: [], on: 0, tabs: [], tab: '', by: [], hover: null };
  if (kind === 'exits') return { ...m, items: exits(w, p) };
  const all = offers(w, p), tabs = tabsOf(w, p, all), tab = (tabs.find((t) => !t.shut) ?? tabs[0])?.to ?? all[0]?.to ?? '', items = (all.find((o) => o.to === tab)?.ways ?? []).map((c) => way(w, p, c));
  return { ...m, tabs, tab, items, on: firstOpen(items) };
}
/** The same list a moment later, with the same line chosen as long as it is there. */
export function freshMenu(m: Menu, w: World, p: Plane): Menu {
  if (m.kind === 'exits') { const items = exits(w, p), kept = items.findIndex((i) => i.id === m.items[m.on]?.id); return { ...m, items, on: kept < 0 ? firstOpen(items) : kept }; }
  const all = offers(w, p), known = all.some((o) => o.to === m.tab), tabs = tabsOf(w, p, all).sort((a, b) => place(m.tabs, a.to) - place(m.tabs, b.to)), tab = known ? m.tab : tabs[0]?.to ?? all[0]?.to ?? '';
  const goal = all.find((o) => o.to === tab), list = (goal?.ways ?? []).map((c) => way(w, p, c)), own = goal && m.by.length ? again(w, p, goal, m.by) : null, mine = !!m.by.length && m.on === m.items.length - 1;
  const mineWay = own && way(w, p, own), items = mineWay ? [...list.filter((i) => i.id !== own.id), { ...mineWay, detail: ['Your way', mineWay.detail].filter(Boolean).join('. ') }] : list, by = own ? m.by : [];
  // the plane has moved on: the way that reads the same is the same way
  const was = m.items[m.on], kept = mine && own ? items.length - 1 : items.findIndex((i) => i.id === was?.id || i.title === was?.title);
  return { ...m, tabs, tab, items, by, on: kept < 0 || !known ? firstOpen(items) : kept, hover: m.hover && goal ? point(w, p, { ...m, by, tab }, m.hover.edge) : null };
}
const place = (tabs: readonly Tab[], to: string): number => { const i = tabs.findIndex((t) => t.to === to); return i < 0 ? 99 : i; };
/** The ways to another of the places, still by the taxiways pointed at if they lead there. */
export const toTab = (m: Menu, w: World, p: Plane, to: string): Menu => { const n = freshMenu({ ...m, tab: to, hover: null }, w, p); return { ...n, on: n.by.length ? n.items.length - 1 : firstOpen(n.items) }; };

const goalOf = (w: World, p: Plane, m: Menu): Offer | undefined => offers(w, p).find((o) => o.to === m.tab);
/** The way by a taxiway, and by those pointed at before. */
export function point(w: World, p: Plane, m: Menu, edge: number): Menu['hover'] {
  const goal = goalOf(w, p, m), found = goal && through(w, p, goal, m.by, edge); return found ? { edge, item: way(w, p, found.choice) } : null;
}
/** Takes the way by this taxiway into the list. Null when no way leads through it. */
export function takeWay(m: Menu, w: World, p: Plane, edge: number): Menu | null {
  const goal = goalOf(w, p, m), found = goal && through(w, p, goal, m.by, edge); if (!found) return null;
  const n = freshMenu({ ...m, by: found.edges, hover: null }, w, p); return { ...n, on: n.items.length - 1 };
}
