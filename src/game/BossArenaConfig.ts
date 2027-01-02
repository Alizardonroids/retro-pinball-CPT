export type BossArenaTableId = 'table1' | 'table2' | 'table3' | 'table4' | 'table5';
export type BossArchetypeId = 'boss1' | 'boss2' | 'boss3' | 'boss4' | 'boss5';

export interface BossArenaPalette {
  backdropTop: string;
  backdropBottom: string;
  wallDark: string;
  wallMid: string;
  wallHighlight: string;
  floorColor: string;
  crystalGlow: string;
  crystalCore: string;
  pillarBase: string;
  pillarCrystal: string;
  pillarFlash: string;
  hazardPrimary: string;
  hazardSecondary: string;
  rageGlow: string;
  shockwavePrimary: string;
  shockwaveSecondary: string;
  hpFill: string;
  hpRageFill: string;
  vortexOuter: string;
  vortexInner: string;
}

export interface BossArenaThemeConfig {
  id: string;
  tableId: BossArenaTableId;
  arenaTitle: string;
  bossName: string;
  bossArchetypeId: BossArchetypeId;
  compendiumId?: string;
  compendiumName: string;
  maxHp: number;
  durationMs: number;
  drainPenaltyMs: number;
  victoryScore: number;
  victoryMoney: number;
  timeoutPerHpScore: number;
  timeoutPerHpMoney: number;
  victoryBallSaverMs: number;
  timeoutBallSaverMs: number;
  exitOrigin: { x: number; y: number };
  phase1AttackLabel: string;
  phase2AttackLabel: string;
  pillarLabel: string;
  palette: BossArenaPalette;
}

export const BOSS_ARENA_CONFIGS: Partial<Record<BossArenaTableId, BossArenaThemeConfig>> = {
  table1: {
    id: 'table1-arena',
    tableId: 'table1',
    arenaTitle: 'COZY BEAR C2 NEST',
    bossName: 'APT29 COZY BEAR',
    bossArchetypeId: 'boss1',
    compendiumId: 't1_18',
    compendiumName: 'APT29 COZY BEAR',
    maxHp: 14,
    durationMs: 60_000,
    drainPenaltyMs: 3_000,
    victoryScore: 50_000,
    victoryMoney: 2_500,
    timeoutPerHpScore: 2_500,
    timeoutPerHpMoney: 100,
    victoryBallSaverMs: 10_000,
    timeoutBallSaverMs: 6_000,
    exitOrigin: { x: 124, y: 292 },
    phase1AttackLabel: 'VORTEX!',
    phase2AttackLabel: 'POWER SLAM!',
    pillarLabel: 'PYLON SHATTER!',
    palette: {
      backdropTop: '#06263A',
      backdropBottom: '#03111E',
      wallDark: '#081C2B',
      wallMid: '#113347',
      wallHighlight: '#2B6E87',
      floorColor: '#0A2C40',
      crystalGlow: '#54ECFF',
      crystalCore: '#E0FEFF',
      pillarBase: '#183C4E',
      pillarCrystal: '#FF3B5C',
      pillarFlash: '#FFD6E0',
      hazardPrimary: '#36C8E0',
      hazardSecondary: '#B5F8FF',
      rageGlow: '#FF5B3A',
      shockwavePrimary: '#7DF3FF',
      shockwaveSecondary: '#FF6B5A',
      hpFill: '#45D9E8',
      hpRageFill: '#FF5B4D',
      vortexOuter: '#041422',
      vortexInner: '#54ECFF',
    },
  },
  table2: {
    id: 'table2-arena',
    tableId: 'table2',
    arenaTitle: 'FIN7 BREACH LAB',
    bossName: 'FIN7 INTRUSION',
    bossArchetypeId: 'boss2',
    compendiumId: 't2_10',
    compendiumName: 'FIN7 INTRUSION',
    maxHp: 14,
    durationMs: 60_000,
    drainPenaltyMs: 3_000,
    victoryScore: 50_000,
    victoryMoney: 2_500,
    timeoutPerHpScore: 2_500,
    timeoutPerHpMoney: 100,
    victoryBallSaverMs: 10_000,
    timeoutBallSaverMs: 6_000,
    exitOrigin: { x: 122, y: 224 },
    phase1AttackLabel: 'BARRAGE!',
    phase2AttackLabel: 'HEAT SURGE!',
    pillarLabel: 'NODE SHATTER!',
    palette: {
      backdropTop: '#180705',
      backdropBottom: '#260D08',
      wallDark: '#1B0907',
      wallMid: '#2E120E',
      wallHighlight: '#542119',
      floorColor: '#24120E',
      crystalGlow: '#FF8C24',
      crystalCore: '#FFF0A8',
      pillarBase: '#2B110C',
      pillarCrystal: '#FF7B24',
      pillarFlash: '#FFE066',
      hazardPrimary: '#FF5722',
      hazardSecondary: '#FFD166',
      rageGlow: '#FF361F',
      shockwavePrimary: '#FFE066',
      shockwaveSecondary: '#FF4E14',
      hpFill: '#FF8C3B',
      hpRageFill: '#FF3B30',
      vortexOuter: '#1A0604',
      vortexInner: '#FF7B24',
    },
  },
  table3: {
    id: 'table3-arena',
    tableId: 'table3',
    arenaTitle: 'LAZARUS LOCKDOWN',
    bossName: 'LAZARUS GROUP',
    bossArchetypeId: 'boss3',
    compendiumId: 't3_24',
    compendiumName: 'LAZARUS GROUP',
    maxHp: 14,
    durationMs: 60_000,
    drainPenaltyMs: 3_000,
    victoryScore: 50_000,
    victoryMoney: 2_500,
    timeoutPerHpScore: 2_500,
    timeoutPerHpMoney: 100,
    victoryBallSaverMs: 10_000,
    timeoutBallSaverMs: 6_000,
    exitOrigin: { x: 124, y: 292 },
    phase1AttackLabel: 'WIPER WAVE!',
    phase2AttackLabel: 'DATA PURGE!',
    pillarLabel: 'NODE ISOLATED!',
    palette: {
      backdropTop: '#0B101D',
      backdropBottom: '#162440',
      wallDark: '#0F192E',
      wallMid: '#162440',
      wallHighlight: '#2B4675',
      floorColor: '#0E172A',
      crystalGlow: '#F2C94C',
      crystalCore: '#FFF8CC',
      pillarBase: '#162440',
      pillarCrystal: '#3EC4D4',
      pillarFlash: '#FFF2A6',
      hazardPrimary: '#3EC4D4',
      hazardSecondary: '#F2C94C',
      rageGlow: '#FF5E3A',
      shockwavePrimary: '#FFE066',
      shockwaveSecondary: '#3EC4D4',
      hpFill: '#F2C94C',
      hpRageFill: '#E04848',
      vortexOuter: '#0B101D',
      vortexInner: '#3EC4D4',
    },
  },
  table4: {
    id: 'table4-arena',
    tableId: 'table4',
    arenaTitle: 'RED CELL CYBER RANGE',
    bossName: 'OPFOR RED CELL OVERLORD',
    bossArchetypeId: 'boss4',
    compendiumId: 't4_11',
    compendiumName: 'RED CELL OVERLORD',
    maxHp: 14,
    durationMs: 60_000,
    drainPenaltyMs: 3_000,
    victoryScore: 50_000,
    victoryMoney: 2_500,
    timeoutPerHpScore: 2_500,
    timeoutPerHpMoney: 100,
    victoryBallSaverMs: 10_000,
    timeoutBallSaverMs: 6_000,
    exitOrigin: { x: 270, y: 212 },
    phase1AttackLabel: 'FIBER TETHER!',
    phase2AttackLabel: 'HOLO-LASER SWEEP!',
    pillarLabel: 'NODE SHATTER!',
    palette: {
      backdropTop: '#06140B',
      backdropBottom: '#0E2918',
      wallDark: '#12331E',
      wallMid: '#1C4D2E',
      wallHighlight: '#2E7346',
      floorColor: '#092115',
      crystalGlow: '#8CE673',
      crystalCore: '#EBFFD6',
      pillarBase: '#183D24',
      pillarCrystal: '#F2C94C',
      pillarFlash: '#FFF6B8',
      hazardPrimary: '#48C26A',
      hazardSecondary: '#F2C94C',
      rageGlow: '#E85D75',
      shockwavePrimary: '#FFE27A',
      shockwaveSecondary: '#48C26A',
      hpFill: '#48C26A',
      hpRageFill: '#D94B5A',
      vortexOuter: '#081C10',
      vortexInner: '#8CE673',
    },
  },
  table5: {
    id: 'table5-arena',
    tableId: 'table5',
    arenaTitle: 'SANDWORM ICS GRID',
    bossName: 'SANDWORM (APT44)',
    bossArchetypeId: 'boss5',
    compendiumId: 't5_07',
    compendiumName: 'SANDWORM (APT44)',
    maxHp: 22,
    durationMs: 60_000,
    drainPenaltyMs: 3_000,
    victoryScore: 50_000,
    victoryMoney: 2_500,
    timeoutPerHpScore: 2_500,
    timeoutPerHpMoney: 100,
    victoryBallSaverMs: 10_000,
    timeoutBallSaverMs: 6_000,
    exitOrigin: { x: 104, y: 284 },
    phase1AttackLabel: 'BUS SURGE!',
    phase2AttackLabel: 'GRID OVERLOAD!',
    pillarLabel: 'RELAY TRIP!',
    palette: {
      backdropTop: '#151A20',
      backdropBottom: '#1C232B',
      wallDark: '#151A20',
      wallMid: '#2C343E',
      wallHighlight: '#98AABF',
      floorColor: '#151A20',
      crystalGlow: '#72D9E6',
      crystalCore: '#E6FAFF',
      pillarBase: '#2C343E',
      pillarCrystal: '#F2C94C',
      pillarFlash: '#FFE4A3',
      hazardPrimary: '#F2C94C',
      hazardSecondary: '#72D9E6',
      rageGlow: '#F2C94C',
      shockwavePrimary: '#F2C94C',
      shockwaveSecondary: '#72D9E6',
      hpFill: '#98AABF',
      hpRageFill: '#F2C94C',
      vortexOuter: '#151A20',
      vortexInner: '#F2C94C',
    },
  },
};

export function getBossArenaConfig(tableId: BossArenaTableId): BossArenaThemeConfig {
  return BOSS_ARENA_CONFIGS[tableId] ?? BOSS_ARENA_CONFIGS.table1!;
}
