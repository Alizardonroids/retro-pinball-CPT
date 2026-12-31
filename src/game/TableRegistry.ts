import type { PinballTargetKind } from '../config/cptConfig';
import type { ThemeId } from '../config/palette';
import type { TableSlotId } from '../config/tables';
import type { MissionFeatureAnchor } from '../render/MissionBeaconRenderer';
import type { SavedRunPreview } from '../ui/TitleScreenModal';
import type { BossArenaEngine } from './BossArenaEngine';
import type { Camera, CameraTarget } from './Camera';
import type { GameState } from './GameState';

export interface PlayableTableEngine {
  readonly bossArena: BossArenaEngine;
  isBossArenaActive(): boolean;
  isBallInPlungerLane(): boolean;
  restartGame(): void;
  spawnBallInPlunger(): void;
  syncHardwareMods(): void;
  step(fixedDtMs: number): void;
  getCameraTarget?(): CameraTarget;
  getMissionFeatureAnchors?(kind: PinballTargetKind): MissionFeatureAnchor[];
  saveRunState(tableId?: TableSlotId): void;
  loadSavedRunState(tableId?: TableSlotId): boolean;
  getSavedRunSummary(tableId?: TableSlotId): SavedRunPreview | null;
  setOnOpenItemShop(cb: () => void): void;
  setOnCloseItemShop(cb: () => void): void;
}

export interface TableBundle {
  readonly id: TableSlotId;
  readonly theme: ThemeId;
  readonly engine: PlayableTableEngine;
  readonly render: (ctx: CanvasRenderingContext2D, state: GameState, camera: Camera) => void;
}

export class TableRegistry {
  private readonly bundles = new Map<TableSlotId, TableBundle>();

  register(bundle: TableBundle): void {
    this.bundles.set(bundle.id, bundle);
  }

  get(id: TableSlotId): TableBundle {
    return this.bundles.get(id) ?? this.bundles.get('table1')!;
  }

  has(id: TableSlotId): boolean {
    return this.bundles.has(id);
  }

  all(): TableBundle[] {
    return Array.from(this.bundles.values());
  }
}
