/**
 * Mobilitätsmodul – rechnet einen Termin in einen vollen Block um:
 * Abfahrt → Anfahrt → Umziehen → Termin → Duschen → Rückfahrt.
 *
 * Phase 2: feste, einstellbare Fahrtzeiten (keine API).
 * Später: VBB/Google Routes als Datenquelle ( Schnittstelle prepareRouteQuery).
 */
import { AppEvent } from './types';
import { fromISODatetime, toISODatetime, fmtTime } from './date';

export interface MobilityConfig {
  /** Anfahrt in Minuten (Standard 35) */
  travelThereMin: number;
  /** Umziehen in Minuten */
  changeMin: number;
  /** Duschen direkt nach dem Termin in Minuten */
  showerMin: number;
  /** Rückfahrt in Minuten */
  travelBackMin: number;
}

export const DEFAULT_MOBILITY: MobilityConfig = {
  travelThereMin: 35,
  changeMin: 10,
  showerMin: 15,
  travelBackMin: 35,
};

export interface MobilityBlock {
  /** Abfahrt von zu Hause */
  departure: Date;
  /** Ankunft am Ort */
  arrival: Date;
  /** Terminstart/-ende (original) */
  eventStart: Date;
  eventEnd: Date;
  /** Nach Duschen */
  readyToReturn: Date;
  /** Wieder zu Hause */
  backHome: Date;
  /** Blockdauer in Minuten */
  totalMin: number;
}

export function buildBlock(event: AppEvent, cfg: MobilityConfig): MobilityBlock {
  const s = fromISODatetime(event.start);
  const e = fromISODatetime(event.end);
  const departure = new Date(s.getTime() - (cfg.travelThereMin + cfg.changeMin) * 60000);
  const arrival = new Date(s.getTime() - cfg.changeMin * 60000);
  const readyToReturn = new Date(e.getTime() + cfg.showerMin * 60000);
  const backHome = new Date(readyToReturn.getTime() + cfg.travelBackMin * 60000);
  return {
    departure, arrival, eventStart: s, eventEnd: e, readyToReturn, backHome,
    totalMin: Math.round((backHome.getTime() - departure.getTime()) / 60000),
  };
}

export function blockSummary(b: MobilityBlock): string {
  return `Abfahrt ${fmtTime(b.departure)} · ${b.totalMin} Min. Block (bis ${fmtTime(b.backHome)})`;
}

/**
 * Prüft, ob der komplette Block in den Tag passt (keine Überschneidung
 * mit Blockern vor Abfahrt / nach Rückkehr).
 */
export function blockConflicts(block: MobilityBlock, otherEvents: AppEvent[]): AppEvent[] {
  const ds = block.departure.getTime();
  const bh = block.backHome.getTime();
  return otherEvents.filter(e => {
    if (e.done) return false;
    const es = fromISODatetime(e.start).getTime();
    const ee = fromISODatetime(e.end).getTime();
    return es < bh && ee > ds && !(es >= ds && ee <= bh) || (es >= ds && ee <= bh);
  }).filter(e => {
    // echter Konflikt: Überlappung mit Blockzeitraum, aber nicht der Block-Termin selbst
    const es = fromISODatetime(e.start).getTime();
    const ee = fromISODatetime(e.end).getTime();
    return es < bh && ee > ds;
  });
}

/** Für spätere echte Routing-APIs vorbereitet (kein Secret in der App). */
export async function fetchRouteMinutes(_from: string, _to: string): Promise<number> {
  throw new Error(
    'Routing-API (VBB/Google Routes) braucht API-Key im Backend. Bis dahin feste Fahrtzeiten in den Einstellungen.',
  );
}
