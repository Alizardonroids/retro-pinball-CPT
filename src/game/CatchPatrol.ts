import type { TableSlotId } from '../config/tables';

export interface CatchPatrolBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly baseY: number;
  readonly ampY: number;
  readonly speedX: number;
  readonly waveSpeedRad: number;
}

export interface CatchPatrolState {
  x: number;
  y: number;
  vx: number;
  patrolPhase: number;
}

/**
 * Verified obstacle-free center patrol corridors across all 5 Specimen tables.
 * Bounds account for the compact catch target ring visual radius (31px outer timer arc)
 * so wild Specimen glide smoothly left/right + up/down without touching bumpers, caves,
 * ramps, spinners, drop banks, or gauges.
 */
export const CATCH_PATROL_BOUNDS: Record<TableSlotId, CatchPatrolBounds> = {
  // Clears left ramp rail (x <= 89), MiniTargetA (88, 434), right HoleTarget Reef (x >= 266), ramp mouth (y=330), 25K XTRA (y=534)
  table1: { minX: 132, maxX: 226, baseY: 468, ampY: 24, speedX: 58, waveSpeedRad: 1.55 },
  // Clears left DropNode bank (x <= 52), right Heat Spinner (266, 434, r=20), Magma Ramp (y=338), HEAT GAUGE (y=544)
  table2: { minX: 104, maxX: 214, baseY: 468, ampY: 24, speedX: 58, waveSpeedRad: 1.55 },
  // Clears left Volt Gauge & orbit guide (x <= 56), Surge Ramp mouth (116, 418), right drop bank (x >= 268), 2X OVERLOAD (y=544)
  table3: { minX: 110, maxX: 228, baseY: 488, ampY: 20, speedX: 58, waveSpeedRad: 1.55 },
  // Clears Canopy Hollow (248, 468, r=17.5) on right, Growth Pedestal/Solar Prism above, and Root Tunnel/upper flippers on left
  table4: { minX: 96, maxX: 192, baseY: 468, ampY: 22, speedX: 58, waveSpeedRad: 1.55 },
  // Clears left DropTarget drop bank (x <= 68), Lighthouse Mart (260, 424, r=17.5) on right, and Forge Ramp mouth (146, 360) above
  table5: { minX: 112, maxX: 208, baseY: 472, ampY: 24, speedX: 58, waveSpeedRad: 1.55 },
};

export function initCatchPatrol(bounds: CatchPatrolBounds): CatchPatrolState {
  return {
    x: (bounds.minX + bounds.maxX) / 2,
    y: bounds.baseY,
    vx: bounds.speedX,
    patrolPhase: 0,
  };
}

export function stepCatchPatrol(
  patrol: CatchPatrolState,
  bounds: CatchPatrolBounds,
  dtSec: number,
): void {
  const safeDt = Math.max(0, dtSec);
  patrol.x += patrol.vx * safeDt;
  if (patrol.x < bounds.minX) {
    patrol.x = bounds.minX;
    patrol.vx = Math.abs(patrol.vx || bounds.speedX);
  } else if (patrol.x > bounds.maxX) {
    patrol.x = bounds.maxX;
    patrol.vx = -Math.abs(patrol.vx || bounds.speedX);
  }
  patrol.patrolPhase += bounds.waveSpeedRad * safeDt;
  patrol.y = bounds.baseY + Math.sin(patrol.patrolPhase) * bounds.ampY;
}
