// The one place page state lives: the trip as last saved, what the visitor is looking at, and any open dialog.
// Components read it with usePlanner; changes go through lib/actions.ts.
import { create } from 'zustand';
import type { TripMapApi } from '@/components/map/leafletMap';
import { resolve, type Ui } from './selectors';
import type { Store } from './store/types';
import type { Expense, OpenTrip, Person, Place, Spot, Stop, Tab, Trip, TripState } from './types';

/** The dialog that is open, and what it is about. An item without an id is a new one. */
export type Form =
  | { kind: 'trip'; item: Partial<Trip> }
  | { kind: 'stop'; item: Partial<Stop>; guess?: boolean }
  | { kind: 'expense'; item: Partial<Expense> }
  | { kind: 'person'; item: Partial<Person> }
  | { kind: 'place'; item: Partial<Spot> }
  | { kind: 'spot'; place: Place; spot?: Spot }
  | { kind: 'settings' }
  | { kind: 'invite' }
  | { kind: 'confirm'; title: string; text: string; yes: string; run: () => Promise<void> };
export type Widths = Partial<Record<Tab, number>>;
export type Snap = 'peek' | 'half' | 'full';
export type Notice = { key: number; text: string; undo?: () => Promise<void>; /** Raised by an open dialog, which covers the page and so shows it itself. */ inDialog: boolean };

type Planner = {
  store: Store | null;
  /** Null until the first load. */
  S: TripState | null;
  /** Why no trip could be opened, or ''. */
  stuck: string;
  /** A shared trip is waiting for the group's password. */
  locked: boolean;
  ui: Ui;
  /** The place chosen on the first screen, before there is a trip. */
  dest: Place | null;
  form: (Form & { key: number }) | null;
  /** The dialog is playing its way out. */
  closing: boolean;
  toast: Notice | null;
  /** How far up the panel is on a phone. */
  snap: Snap;
  /** How wide someone dragged the panel on a wide screen, for each tab they did. */
  widths: Widths;
  /** Whether someone asked to see landmarks. Null until they choose: then a trip that has a location hides them. */
  landmarks: boolean | null;
  /** The item under the pointer, and on which side, so the other side can light up. */
  hover: { id: string; on: 'map' | 'list' };
};
const WIDTHS = 'laag-widths';
function savedWidths(): Widths { try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(WIDTHS) ?? '{}')).filter(([, w]) => Number.isFinite(w))); } catch { return {}; } }
export const saveWidths = (w: Widths) => { try { localStorage.setItem(WIDTHS, JSON.stringify(w)); } catch { /* full or blocked: it lasts until the page closes */ } };
const LANDMARKS = 'laag-landmarks';
function savedLandmarks() { try { const v = localStorage.getItem(LANDMARKS); return v ? v === 'on' : null; } catch { return null; } }
export const saveLandmarks = (on: boolean) => { try { localStorage.setItem(LANDMARKS, on ? 'on' : 'off'); } catch { /* as above */ } };

export const firstUi = (): Ui => ({ tab: 'plan', day: '', sel: '', cal: 'hours' });
export const usePlanner = create<Planner>()(() => ({ store: null, S: null, stuck: '', locked: false, ui: firstUi(), dest: null, form: null, closing: false, toast: null, snap: 'half', widths: savedWidths(), landmarks: savedLandmarks(), hover: { id: '', on: 'list' } }));

export const isOpen = (S: TripState | null): S is OpenTrip => !!S?.trip;
/** The open trip and the view of it, corrected for changes. Throws without a trip: callers only exist when there is one. */
export function current() {
  const { S, ui, store } = usePlanner.getState();
  if (!isOpen(S) || !store) throw new Error('No trip is open');
  return { S, ui: resolve(S, ui), store };
}

/** The live map, for commands such as flying somewhere. Null while it is not on the page. */
export const mapHandle: { current: TripMapApi | null } = { current: null };
