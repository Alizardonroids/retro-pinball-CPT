export type ActiveCptTableId = 'table1' | 'table2' | 'table3' | 'table4' | 'table5';

export type MockScenarioId = 'mock_hunt' | 'mock_pentest' | 'mock_ir' | 'mock_ot';

export type OtIcsSiteId =
  | 'power_plant'
  | 'bridge_control'
  | 'airport_baggage'
  | 'grain_production'
  | 'cargo_terminal';

export type CrewRoleCode = 'ML' | 'CL' | 'NA' | 'HA';

export type CrewSyncStageId = 'forming' | 'storming' | 'norming' | 'performing';

export type MissionPhaseId = 'PREP' | 'EXEC' | 'POST_MISSION' | 'COMPLETE';

export type PinballTargetKind =
  | 'rollovers'
  | 'drop_targets'
  | 'spinner_orbit'
  | 'ramp'
  | 'skyway_ramp'
  | 'bumpers'
  | 'center_pocket'
  | 'armory_door'
  | 'capture_or_boss';

export const TABLE_FEATURE_LABELS: Record<
  ActiveCptTableId,
  Record<PinballTargetKind, string>
> = {
  table1: {
    rollovers: 'CREW LANES',
    drop_targets: 'IOC DROP BANK',
    spinner_orbit: 'PACKET SPINNER',
    ramp: 'FIBER RAMP',
    skyway_ramp: 'SKYWAY RAMP',
    bumpers: 'SOC BUMPERS',
    center_pocket: 'DATA SINK',
    armory_door: 'ARMORY GATE',
    capture_or_boss: 'CATCH / APT29',
  },
  table2: {
    rollovers: 'CREW LANES',
    drop_targets: 'EXPLOIT TARGETS',
    spinner_orbit: 'SCAN SPINNER',
    ramp: 'MAGMA RAMP',
    skyway_ramp: 'FLAME SKYWAY',
    bumpers: 'PROXY BUMPERS',
    center_pocket: 'C2 VORTEX',
    armory_door: 'MANSION ARMORY',
    capture_or_boss: 'CATCH / FIN7',
  },
  table3: {
    rollovers: 'CREW LANES',
    drop_targets: 'EVIDENCE BANK',
    spinner_orbit: 'DISK SPINNER',
    ramp: 'SURGE RAMP',
    skyway_ramp: 'UPPER WIREFORM',
    bumpers: 'TRIAGE BUMPERS',
    center_pocket: 'TESLA VAULT',
    armory_door: 'LAB ARMORY',
    capture_or_boss: 'CATCH / LAZARUS',
  },
  table4: {
    rollovers: 'CREW LANES',
    drop_targets: 'INJECT DROP BANK',
    spinner_orbit: 'TELEMETRY SPINNER',
    ramp: 'RED-TEAM RAILWAY',
    skyway_ramp: 'BLUE-TEAM RAILWAY',
    bumpers: 'SIM NODE BUMPERS',
    center_pocket: 'OPFOR CORE SCOOP',
    armory_door: 'RANGE ARMORY',
    capture_or_boss: 'CATCH / OVERLORD',
  },
  table5: {
    rollovers: 'CREW LANES',
    drop_targets: 'PLC BREAKER BANK',
    spinner_orbit: 'BUS SPINNER',
    ramp: 'OT BUSWAY',
    skyway_ramp: 'GIRDER RAMP',
    bumpers: 'RELAY BUMPERS',
    center_pocket: 'FOUNDRY LOCK',
    armory_door: 'OT ARMORY',
    capture_or_boss: 'CATCH / APT44',
  },
};

export type FieldConsumableScope = 'shared' | ActiveCptTableId;
export type FieldConsumableTrigger = 'instant' | 'pocket';

export type FieldConsumableId =
  // Shared (4)
  | 'field_battery'
  | 'evo_accelerator'
  | 'crew_sync_boost'
  | 'extra_ball_req'
  // Table 1 Threat Hunting (3)
  | 'th_ioc_pack'
  | 'th_yara_sweep'
  | 'th_pcap_dump'
  // Table 2 Pentesting (3)
  | 'pt_cli_macro'
  | 'pt_exploit_payload'
  | 'pt_roe_waiver'
  // Table 3 Incident Response (3)
  | 'ir_disk_cloner'
  | 'ir_host_isolation'
  | 'ir_ram_dump'
  // Table 4 Mock Mission (3)
  | 'sim_white_cell'
  | 'sim_snapshot'
  | 'sim_roe_pass'
  // Table 5 OT / ICS (3)
  | 'ot_network_tap'
  | 'ot_golden_plc'
  | 'ot_maint_window';

export interface FieldConsumableSpec {
  readonly id: FieldConsumableId;
  readonly name: string;
  readonly hudTag: string;
  readonly scope: FieldConsumableScope;
  readonly trigger: FieldConsumableTrigger;
  readonly cost: number;
  readonly icon: string;
  readonly shortEffect: string;
  readonly description: string;
  readonly accentColor: string;
  readonly advancesMissionTask?: boolean;
}

export const MAX_POCKET_CONSUMABLES = 2;
export const MAX_EXTRA_BALLS_PURCHASED = 2;

export const FIELD_CONSUMABLE_CATALOG: readonly FieldConsumableSpec[] = [
  // Shared (4)
  {
    id: 'field_battery',
    name: 'FIELD BATTERY',
    hudTag: 'BATT',
    scope: 'shared',
    trigger: 'instant',
    cost: 320,
    icon: '🔋',
    shortEffect: '15S BALL SAVER',
    description: 'Restores/activates a 15-second Ball Saver shield immediately on exit.',
    accentColor: '#48C26A',
  },
  {
    id: 'evo_accelerator',
    name: 'TTP ACCELERATOR',
    hudTag: 'TTP',
    scope: 'shared',
    trigger: 'instant',
    cost: 400,
    icon: '🧬',
    shortEffect: 'QUEUE TTP HUNT',
    description: 'Queues immediate TTP Upgrade Mode (or +3,000 bonus pts if maxed).',
    accentColor: '#FFE066',
  },
  {
    id: 'crew_sync_boost',
    name: 'CREW SYNC BOOST',
    hudTag: 'SYNC',
    scope: 'shared',
    trigger: 'instant',
    cost: 290,
    icon: '📡',
    shortEffect: '+1X MULT BURST',
    description: 'Grants +1x table score multiplier and an instant +1,500 score burst.',
    accentColor: '#3EC4D4',
  },
  {
    id: 'extra_ball_req',
    name: 'EXTRA BALL REQ',
    hudTag: '+BALL',
    scope: 'shared',
    trigger: 'instant',
    cost: 650,
    icon: '◎',
    shortEffect: '+1 EXTRA BALL',
    description: 'Requisitions +1 Extra Ball for this run (max 2 purchased per run).',
    accentColor: '#A855F7',
  },
  // Table 1 Threat Hunting (3)
  {
    id: 'th_ioc_pack',
    name: 'IOC FEED PACK',
    hudTag: 'IOC',
    scope: 'table1',
    trigger: 'pocket',
    cost: 260,
    icon: '🎯',
    shortEffect: '+1 TASK · CATCH+',
    description: 'Pocket [C]: Advances active task +1 pip & boosts Capture window/score.',
    accentColor: '#38D4EC',
    advancesMissionTask: true,
  },
  {
    id: 'th_yara_sweep',
    name: 'YARA RULE SWEEP',
    hudTag: 'YARA',
    scope: 'table1',
    trigger: 'pocket',
    cost: 300,
    icon: '🔍',
    shortEffect: '+1 TASK · +2.5K',
    description: 'Pocket [C]: Advances active task +1 pip & scores a YARA Threat Sweep.',
    accentColor: '#6CE6FF',
    advancesMissionTask: true,
  },
  {
    id: 'th_pcap_dump',
    name: 'PCAP CAPTURE DUMP',
    hudTag: 'PCAP',
    scope: 'table1',
    trigger: 'instant',
    cost: 270,
    icon: '📦',
    shortEffect: '+1 TASK · +60 CR',
    description: 'Instant: Advances active task +1 pip, logs telemetry & rebates +60 CR.',
    accentColor: '#48C2E6',
    advancesMissionTask: true,
  },
  // Table 2 Pentesting (3)
  {
    id: 'pt_cli_macro',
    name: 'CLI COMMAND MACRO',
    hudTag: 'CLI',
    scope: 'table2',
    trigger: 'pocket',
    cost: 260,
    icon: '⌨',
    shortEffect: '+1 TASK · +2.5K',
    description: 'Pocket [C]: Chains automated CLI recon to advance active task +1 pip.',
    accentColor: '#FF8C2E',
    advancesMissionTask: true,
  },
  {
    id: 'pt_exploit_payload',
    name: 'EXPLOIT PAYLOAD',
    hudTag: 'EXPL',
    scope: 'table2',
    trigger: 'pocket',
    cost: 350,
    icon: '💥',
    shortEffect: '+2 BOSS DMG · +1',
    description: 'Pocket [C]: Grants +2 Boss Arena bonus damage & advances active task +1 pip.',
    accentColor: '#F2643B',
    advancesMissionTask: true,
  },
  {
    id: 'pt_roe_waiver',
    name: 'ROE WAIVER',
    hudTag: 'ROE',
    scope: 'table2',
    trigger: 'instant',
    cost: 240,
    icon: '📜',
    shortEffect: 'ABSORB 1 TILT',
    description: 'Instant: Stores +1 ROE Waiver that automatically absorbs the next tilt.',
    accentColor: '#FFD166',
  },
  // Table 3 Incident Response (3)
  {
    id: 'ir_disk_cloner',
    name: 'DISK CLONING RIG',
    hudTag: 'CLONE',
    scope: 'table3',
    trigger: 'pocket',
    cost: 290,
    icon: '💾',
    shortEffect: '+1 TASK · +3K',
    description: 'Pocket [C]: Clones target disk to advance active task +1 pip & +3K pts.',
    accentColor: '#F2C94C',
    advancesMissionTask: true,
  },
  {
    id: 'ir_host_isolation',
    name: 'HOST ISOLATION',
    hudTag: 'ISOL',
    scope: 'table3',
    trigger: 'pocket',
    cost: 320,
    icon: '🛡',
    shortEffect: '15S SAVE · +1',
    description: 'Pocket [C]: Triggers 15s Containment Saver & advances active task +1 pip.',
    accentColor: '#5CE1E6',
    advancesMissionTask: true,
  },
  {
    id: 'ir_ram_dump',
    name: 'VOLATILE RAM DUMP',
    hudTag: 'RAM',
    scope: 'table3',
    trigger: 'instant',
    cost: 280,
    icon: '⚡',
    shortEffect: '+1 TASK · +1X',
    description: 'Instant: Advances active task +1 pip & grants +1x table score multiplier.',
    accentColor: '#FFE066',
    advancesMissionTask: true,
  },
  // Table 4 Mock Mission (3)
  {
    id: 'sim_white_cell',
    name: 'WHITE-CELL INJECT',
    hudTag: 'INJ',
    scope: 'table4',
    trigger: 'pocket',
    cost: 280,
    icon: '🎯',
    shortEffect: '+1 TASK · +2.5K',
    description: 'Pocket [C]: Fires a white-cell inject to advance active task +1 pip & +2.5K pts.',
    accentColor: '#48C26A',
    advancesMissionTask: true,
  },
  {
    id: 'sim_snapshot',
    name: 'RANGE SNAPSHOT',
    hudTag: 'SNAP',
    scope: 'table4',
    trigger: 'pocket',
    cost: 330,
    icon: '📸',
    shortEffect: '15S SAVE · CLR',
    description: 'Pocket [C]: 15s Ball Saver, clears nudge heat & advances active task +1 pip.',
    accentColor: '#8CE673',
    advancesMissionTask: true,
  },
  {
    id: 'sim_roe_pass',
    name: 'ROE OBSERVER PASS',
    hudTag: 'PASS',
    scope: 'table4',
    trigger: 'instant',
    cost: 260,
    icon: '🛡',
    shortEffect: 'ROE+1 · +1X',
    description: 'Instant: Adds +1 ROE Waiver charge & grants +1x table score multiplier.',
    accentColor: '#F2C94C',
  },
  // Table 5 OT / ICS (3)
  {
    id: 'ot_network_tap',
    name: 'PASSIVE NETWORK TAP',
    hudTag: 'TAP',
    scope: 'table5',
    trigger: 'pocket',
    cost: 280,
    icon: '🔌',
    shortEffect: '+1 TASK · +2.5K',
    description: 'Pocket [C]: Taps SCADA bus to advance active task +1 pip & score bonus.',
    accentColor: '#72D9E6',
    advancesMissionTask: true,
  },
  {
    id: 'ot_golden_plc',
    name: 'GOLDEN PLC IMAGE',
    hudTag: 'PLC',
    scope: 'table5',
    trigger: 'pocket',
    cost: 340,
    icon: '🏭',
    shortEffect: '15S SAVE · CLR',
    description: 'Pocket [C]: 15s Interlock Saver, clears nudge heat & +1 task pip.',
    accentColor: '#9BB0C9',
    advancesMissionTask: true,
  },
  {
    id: 'ot_maint_window',
    name: 'MAINT WINDOW PASS',
    hudTag: 'MAINT',
    scope: 'table5',
    trigger: 'instant',
    cost: 250,
    icon: '🛠',
    shortEffect: 'ROE+1 · +12S',
    description: 'Instant: Adds +1 ROE Waiver charge & extends Ball Saver shield by 12s.',
    accentColor: '#F0A848',
  },
] as const;

export function getConsumablesForTable(tableId: string): FieldConsumableSpec[] {
  const unique = FIELD_CONSUMABLE_CATALOG.filter((c) => c.scope === tableId);
  const shared = FIELD_CONSUMABLE_CATALOG.filter((c) => c.scope === 'shared');
  return [...unique, ...shared];
}

export function getFieldConsumableSpec(id: FieldConsumableId): FieldConsumableSpec | undefined {
  return FIELD_CONSUMABLE_CATALOG.find((c) => c.id === id);
}

export type ToolsetPerkId =
  | 'fly_away_kit'
  | 'nodes'
  | 'laptops'
  | 'wireguard_keys'
  | 'kali'
  | 'nmap'
  | 'metasploit'
  | 'c2_framework'
  | 'sensors'
  | 'siem'
  | 'disk_imaging'
  | 'forensic_node';

export type LogGrade = 'S' | 'A' | 'B' | 'C';

export type MitreTCodeId =
  // Threat Hunting (table1)
  | 'T1071'
  | 'T1053'
  | 'T1055'
  | 'T1021'
  | 'T1041'
  // Pentesting (table2)
  | 'T1595'
  | 'T1190'
  | 'T1059'
  | 'T1003'
  | 'T1078'
  // Incident Response (table3)
  | 'T1486'
  | 'T1562'
  | 'T1490'
  | 'T1070'
  | 'T1567'
  // Mock Mission / Cyber Range (table4)
  | 'T1087'
  | 'T1018'
  | 'T1110'
  | 'T1558'
  | 'T1547'
  | 'T1027'
  | 'T0846'
  | 'T0801'
  // OT / ICS (table5)
  | 'T0855'
  | 'T0836'
  | 'T0831'
  | 'T0816'
  | 'T0879'
  | 'T0826'
  | 'T0882';

export interface CrewSyncStageSpec {
  readonly index: number;
  readonly id: CrewSyncStageId;
  readonly label: string;
  readonly shortLabel: string;
  readonly multiplier: number;
  readonly color: string;
  readonly darkColor: string;
  readonly bannerColor: string;
}

export const CREW_ROLE_LABELS: readonly CrewRoleCode[] = ['ML', 'CL', 'NA', 'HA'] as const;

export const CREW_ROLE_FULL_NAMES: Record<CrewRoleCode, string> = {
  ML: 'Mission Lead',
  CL: 'Crew Lead',
  NA: 'Network Analyst',
  HA: 'Host Analyst',
};

export const CREW_SYNC_STAGES: readonly CrewSyncStageSpec[] = [
  {
    index: 0,
    id: 'forming',
    label: 'FORMING',
    shortLabel: 'FORM',
    multiplier: 1,
    color: '#38D4EC',
    darkColor: '#135D78',
    bannerColor: '#38D4EC',
  },
  {
    index: 1,
    id: 'storming',
    label: 'STORMING',
    shortLabel: 'STORM',
    multiplier: 2,
    color: '#FF8C2E',
    darkColor: '#8F3E0E',
    bannerColor: '#FF8C2E',
  },
  {
    index: 2,
    id: 'norming',
    label: 'NORMING',
    shortLabel: 'NORM',
    multiplier: 3,
    color: '#38D98A',
    darkColor: '#146642',
    bannerColor: '#F2C94C',
  },
  {
    index: 3,
    id: 'performing',
    label: 'PERFORMING',
    shortLabel: 'PERF',
    multiplier: 4,
    color: '#A855F7',
    darkColor: '#54228A',
    bannerColor: '#A855F7',
  },
] as const;

export const ACTIVE_CPT_TABLES: readonly ActiveCptTableId[] = [
  'table1',
  'table2',
  'table3',
  'table4',
  'table5',
] as const;

export const ROE_ENFORCED_TABLES: ReadonlySet<string> = new Set<string>([
  'table2',
  'table4',
  'table5',
]);

export function isActiveCptTable(tableId: string): tableId is ActiveCptTableId {
  return (
    tableId === 'table1' ||
    tableId === 'table2' ||
    tableId === 'table3' ||
    tableId === 'table4' ||
    tableId === 'table5'
  );
}

export function isRoeEnforcedTable(tableId: string): boolean {
  return ROE_ENFORCED_TABLES.has(tableId);
}

export interface OtIcsPaletteOverride {
  readonly accentPrimary: string;
  readonly accentPrimaryDark: string;
  readonly accentSecondary: string;
  readonly accentSecondaryDark: string;
  readonly charge: string;
  readonly chargeDark: string;
  readonly chargeFoam: string;
  readonly bgTop: string;
  readonly bgBottom: string;
  readonly accentGlow: string;
}

export interface OtMissionStepTemplate {
  readonly id: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly primaryTarget: PinballTargetKind;
  readonly requiredHits: number;
  readonly actionVerb: string;
  readonly timeLimitMs?: number;
  readonly mitreCode?: MitreTCodeId;
}

export interface OtIcsMissionProfile {
  readonly prep: readonly [
    OtMissionStepTemplate,
    OtMissionStepTemplate,
    OtMissionStepTemplate,
    OtMissionStepTemplate,
    OtMissionStepTemplate,
    OtMissionStepTemplate,
    OtMissionStepTemplate,
  ];
  readonly exec: readonly [
    OtMissionStepTemplate,
    OtMissionStepTemplate,
    OtMissionStepTemplate,
    OtMissionStepTemplate,
    OtMissionStepTemplate,
  ];
  readonly post: readonly [
    OtMissionStepTemplate,
    OtMissionStepTemplate,
    OtMissionStepTemplate,
    OtMissionStepTemplate,
  ];
}

export interface OtIcsSiteSpec {
  readonly id: OtIcsSiteId;
  readonly icon: string;
  readonly name: string;
  readonly shortName: string;
  readonly hudTag: string;
  readonly marqueeLabel: string;
  readonly tagline: string;
  readonly palette: OtIcsPaletteOverride;
  readonly execMitreTasks: readonly [
    { readonly code: MitreTCodeId; readonly task: string; readonly docLabel: string },
    { readonly code: MitreTCodeId; readonly task: string; readonly docLabel: string },
    { readonly code: MitreTCodeId; readonly task: string; readonly docLabel: string },
  ];
  readonly missionProfile: OtIcsMissionProfile;
}

export const OT_ICS_SITES: readonly OtIcsSiteSpec[] = [
  {
    id: 'power_plant',
    icon: '⚡',
    name: 'Power Plant',
    shortName: 'POWER PLANT',
    hudTag: 'PWR PLANT',
    marqueeLabel: 'POWER PLANT SCADA',
    tagline: 'Turbine governors, relay protection & substation PLC safety.',
    palette: {
      accentPrimary: '#E6A832',
      accentPrimaryDark: '#8F6212',
      accentSecondary: '#4CC4E0',
      accentSecondaryDark: '#1F6A7D',
      charge: '#FFE066',
      chargeDark: '#8C6E10',
      chargeFoam: '#FFF9D6',
      bgTop: '#2C343E',
      bgBottom: '#151A20',
      accentGlow: 'rgba(230, 168, 50, 0.36)',
    },
    execMitreTasks: [
      { code: 'T0855', task: 'Block Unauthorized Breaker Cmd', docLabel: 'Doc T0855 Turbine Logs' },
      { code: 'T0836', task: 'Verify Relay Setpoint Ranges', docLabel: 'Doc T0836 Setpoint Diff' },
      { code: 'T0855', task: 'Log Substation PLC Findings', docLabel: 'Doc T0855/T0836 Report' },
    ],
    missionProfile: {
      prep: [
        { id: 'prep_kit', label: 'Turbine Diagnostics Kit', shortLabel: 'TURBINE KIT', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT' },
        { id: 'prep_travel', label: 'Grid Substation Access', shortLabel: 'GRID ACCESS', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN' },
        { id: 'prep_intro_call', label: 'Plant Control Brief', shortLabel: 'PLANT BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR' },
        { id: 'prep_scoping', label: 'Relay Protection Scope', shortLabel: 'RELAY SCOPE', primaryTarget: 'bumpers', requiredHits: 4, actionVerb: 'HIT' },
        { id: 'prep_intel', label: 'Substation Threat Intel', shortLabel: 'SUBSTN INTEL', primaryTarget: 'ramp', requiredHits: 1, actionVerb: 'CLIMB' },
        { id: 'prep_som', label: 'Grid Islanding Plan', shortLabel: 'ISLAND PLAN', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'ENTER' },
        { id: 'prep_risk', label: 'High-Voltage Safety ROE', shortLabel: 'SAFETY ROE', primaryTarget: 'armory_door', requiredHits: 1, actionVerb: 'CHECK' },
      ],
      exec: [
        { id: 'exec_connect', label: 'SCADA Historian Uplink', shortLabel: 'SCADA LINK', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE' },
        { id: 'exec_onsite_kit', label: 'Breaker Panel Tap Rig', shortLabel: 'BREAKER RIG', primaryTarget: 'drop_targets', requiredHits: 3, actionVerb: 'HIT' },
        { id: 'exec_mitre_list', label: 'POWER PLANT: Block Unauthorized Breaker Cmd', shortLabel: 'TTP T0855', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN', mitreCode: 'T0855' },
        { id: 'exec_task_complete', label: 'Verify Relay Setpoint Ranges', shortLabel: 'TASK T0836', primaryTarget: 'capture_or_boss', requiredHits: 2, actionVerb: 'PLAY', mitreCode: 'T0836' },
        { id: 'exec_doc_findings', label: 'Doc T0855/T0836 Report', shortLabel: 'DOC T0855', primaryTarget: 'center_pocket', requiredHits: 2, actionVerb: 'ENTER', mitreCode: 'T0855' },
      ],
      post: [
        { id: 'post_outbrief', label: 'Grid Ops Outbrief', shortLabel: 'GRID BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR', timeLimitMs: 28_000 },
        { id: 'post_draft_report', label: 'Draft Relay Findings', shortLabel: 'RELAY DRAFT', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT', timeLimitMs: 28_000 },
        { id: 'post_recommendations', label: 'Breaker Trip Hardening', shortLabel: 'RECOMMENDATIONS', primaryTarget: 'ramp', requiredHits: 1, actionVerb: 'CLIMB', timeLimitMs: 26_000 },
        { id: 'post_submit_final', label: 'Submit Substation Sign-Off', shortLabel: 'SIGN-OFF', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'LOCK', timeLimitMs: 26_000 },
      ],
    },
  },
  {
    id: 'bridge_control',
    icon: '⊞',
    name: 'Bridge Control',
    shortName: 'BRIDGE CTRL',
    hudTag: 'BRIDGE PLC',
    marqueeLabel: 'BRIDGE CONTROL PLC',
    tagline: 'Drawbridge hydraulics, interlock gates & marine signal logic.',
    palette: {
      accentPrimary: '#4FA6D8',
      accentPrimaryDark: '#23597A',
      accentSecondary: '#F29F3D',
      accentSecondaryDark: '#995A15',
      charge: '#7EE0F0',
      chargeDark: '#246B7A',
      chargeFoam: '#E6FBFF',
      bgTop: '#2C343E',
      bgBottom: '#151A20',
      accentGlow: 'rgba(79, 166, 216, 0.38)',
    },
    execMitreTasks: [
      { code: 'T0831', task: 'Audit Hydraulic Control Loop', docLabel: 'Doc T0831 Gate Interlock' },
      { code: 'T0836', task: 'Check Lift Angle Thresholds', docLabel: 'Doc T0836 Lift Params' },
      { code: 'T0831', task: 'Map Control Abuse Findings', docLabel: 'Doc T0831 Marine Brief' },
    ],
    missionProfile: {
      prep: [
        { id: 'prep_kit', label: 'Hydraulic PLC Test Kit', shortLabel: 'PLC KIT', primaryTarget: 'armory_door', requiredHits: 1, actionVerb: 'CHECK' },
        { id: 'prep_travel', label: 'Drawbridge Span Survey', shortLabel: 'SPAN SURVEY', primaryTarget: 'ramp', requiredHits: 2, actionVerb: 'CLIMB' },
        { id: 'prep_intro_call', label: 'Harbor Master Call', shortLabel: 'PORT CALL', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR' },
        { id: 'prep_scoping', label: 'Gate Interlock Relays', shortLabel: 'GATE RELAYS', primaryTarget: 'bumpers', requiredHits: 3, actionVerb: 'HIT' },
        { id: 'prep_intel', label: 'Marine Signal Intel', shortLabel: 'MARINE INTEL', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN' },
        { id: 'prep_som', label: 'Span Lift Contingency', shortLabel: 'LIFT PLAN', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE' },
        { id: 'prep_risk', label: 'Traffic Lockout ROE', shortLabel: 'LOCK ROE', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT' },
      ],
      exec: [
        { id: 'exec_connect', label: 'Control House Bus Link', shortLabel: 'SPAN UPLINK', primaryTarget: 'ramp', requiredHits: 2, actionVerb: 'CLIMB' },
        { id: 'exec_onsite_kit', label: 'Gate Sensor Tap Setup', shortLabel: 'GATE SENSORS', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'ENTER' },
        { id: 'exec_mitre_list', label: 'BRIDGE CTRL: Audit Hydraulic Control Loop', shortLabel: 'TTP T0831', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE', mitreCode: 'T0831' },
        { id: 'exec_task_complete', label: 'Check Lift Angle Thresholds', shortLabel: 'TASK T0836', primaryTarget: 'capture_or_boss', requiredHits: 2, actionVerb: 'PLAY', mitreCode: 'T0836' },
        { id: 'exec_doc_findings', label: 'Doc T0831 Marine Brief', shortLabel: 'DOC T0831', primaryTarget: 'drop_targets', requiredHits: 3, actionVerb: 'HIT', mitreCode: 'T0831' },
      ],
      post: [
        { id: 'post_outbrief', label: 'Harbor Ops Outbrief', shortLabel: 'HARBOR BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR', timeLimitMs: 28_000 },
        { id: 'post_draft_report', label: 'Draft Span Audit Report', shortLabel: 'SPAN DRAFT', primaryTarget: 'ramp', requiredHits: 1, actionVerb: 'CLIMB', timeLimitMs: 28_000 },
        { id: 'post_recommendations', label: 'Interlock Gate Recs', shortLabel: 'RECOMMENDATIONS', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN', timeLimitMs: 26_000 },
        { id: 'post_submit_final', label: 'Clear Bridge Operations', shortLabel: 'CLEAR SPAN', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'LOCK', timeLimitMs: 26_000 },
      ],
    },
  },
  {
    id: 'airport_baggage',
    icon: '✈',
    name: 'Airport Baggage System',
    shortName: 'AIRPORT BAG',
    hudTag: 'AIRPORT ICS',
    marqueeLabel: 'AIRPORT BAGGAGE ICS',
    tagline: 'Conveyor diverters, RFID sorters & terminal PLC network.',
    palette: {
      accentPrimary: '#6EB8E6',
      accentPrimaryDark: '#306285',
      accentSecondary: '#E06C75',
      accentSecondaryDark: '#8A333A',
      charge: '#A6E1FF',
      chargeDark: '#2E678A',
      chargeFoam: '#EFF9FF',
      bgTop: '#2C343E',
      bgBottom: '#151A20',
      accentGlow: 'rgba(110, 184, 230, 0.36)',
    },
    execMitreTasks: [
      { code: 'T0816', task: 'Stop Sorter PLC Reboot Loop', docLabel: 'Doc T0816 Uptime Logs' },
      { code: 'T0826', task: 'Restore Conveyor Availability', docLabel: 'Doc T0826 Sorter SLA' },
      { code: 'T0816', task: 'Document Divert Fault TTPs', docLabel: 'Doc T0816/T0826 Brief' },
    ],
    missionProfile: {
      prep: [
        { id: 'prep_kit', label: 'RFID Sorter Probe Kit', shortLabel: 'RFID KIT', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN' },
        { id: 'prep_travel', label: 'Conveyor Hall Survey', shortLabel: 'BELT SURVEY', primaryTarget: 'bumpers', requiredHits: 4, actionVerb: 'HIT' },
        { id: 'prep_intro_call', label: 'Terminal Ops Brief', shortLabel: 'OPS BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR' },
        { id: 'prep_scoping', label: 'Diverter PLC Scope', shortLabel: 'SORTER SCOPE', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT' },
        { id: 'prep_intel', label: 'Baggage Tag Threat Intel', shortLabel: 'TAG INTEL', primaryTarget: 'ramp', requiredHits: 1, actionVerb: 'CLIMB' },
        { id: 'prep_som', label: 'Belt Routing Fallback', shortLabel: 'ROUTING PLAN', primaryTarget: 'spinner_orbit', requiredHits: 3, actionVerb: 'SPIN' },
        { id: 'prep_risk', label: 'Flight SLA Risk ROE', shortLabel: 'SLA RISK', primaryTarget: 'armory_door', requiredHits: 1, actionVerb: 'CHECK' },
      ],
      exec: [
        { id: 'exec_connect', label: 'Terminal PLC Bus Tap', shortLabel: 'TERMINAL TAP', primaryTarget: 'spinner_orbit', requiredHits: 3, actionVerb: 'SPIN' },
        { id: 'exec_onsite_kit', label: 'Diverter Sensor Check', shortLabel: 'DIVERT CHECK', primaryTarget: 'bumpers', requiredHits: 5, actionVerb: 'HIT' },
        { id: 'exec_mitre_list', label: 'AIRPORT BAG: Stop Sorter PLC Reboot Loop', shortLabel: 'TTP T0816', primaryTarget: 'drop_targets', requiredHits: 3, actionVerb: 'HIT', mitreCode: 'T0816' },
        { id: 'exec_task_complete', label: 'Restore Conveyor Availability', shortLabel: 'TASK T0826', primaryTarget: 'capture_or_boss', requiredHits: 2, actionVerb: 'PLAY', mitreCode: 'T0826' },
        { id: 'exec_doc_findings', label: 'Doc T0816/T0826 Brief', shortLabel: 'DOC T0816', primaryTarget: 'ramp', requiredHits: 2, actionVerb: 'CLIMB', mitreCode: 'T0816' },
      ],
      post: [
        { id: 'post_outbrief', label: 'Terminal Ops Outbrief', shortLabel: 'OPS OUTBRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR', timeLimitMs: 28_000 },
        { id: 'post_draft_report', label: 'Draft Sorter SLA Report', shortLabel: 'SLA DRAFT', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN', timeLimitMs: 28_000 },
        { id: 'post_recommendations', label: 'Conveyor Fault Recs', shortLabel: 'RECOMMENDATIONS', primaryTarget: 'bumpers', requiredHits: 4, actionVerb: 'HIT', timeLimitMs: 26_000 },
        { id: 'post_submit_final', label: 'File Airport OT Report', shortLabel: 'FILE REPORT', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'LOCK', timeLimitMs: 26_000 },
      ],
    },
  },
  {
    id: 'grain_production',
    icon: '❖',
    name: 'Grain Production',
    shortName: 'GRAIN SILO',
    hudTag: 'GRAIN ICS',
    marqueeLabel: 'GRAIN SILO AUTOMATION',
    tagline: 'Silo climate sensors, auger drives & mill batch controllers.',
    palette: {
      accentPrimary: '#7AC261',
      accentPrimaryDark: '#3D732A',
      accentSecondary: '#E6B84C',
      accentSecondaryDark: '#8C6A1B',
      charge: '#B6F08A',
      chargeDark: '#477D26',
      chargeFoam: '#F0FFE3',
      bgTop: '#2C343E',
      bgBottom: '#151A20',
      accentGlow: 'rgba(122, 194, 97, 0.36)',
    },
    execMitreTasks: [
      { code: 'T0879', task: 'Safeguard Silo Temp Limits', docLabel: 'Doc T0879 Hazard Telemetry' },
      { code: 'T0836', task: 'Lock Auger Speed Parameters', docLabel: 'Doc T0836 Batch Spec' },
      { code: 'T0879', task: 'Map Safety-Trip Findings', docLabel: 'Doc T0879 Safety Log' },
    ],
    missionProfile: {
      prep: [
        { id: 'prep_kit', label: 'Climate Sensor Test Kit', shortLabel: 'SENSOR KIT', primaryTarget: 'bumpers', requiredHits: 3, actionVerb: 'HIT' },
        { id: 'prep_travel', label: 'Silo Vault Inspection', shortLabel: 'SILO ACCESS', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'ENTER' },
        { id: 'prep_intro_call', label: 'Mill Operator Brief', shortLabel: 'MILL BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR' },
        { id: 'prep_scoping', label: 'Auger Drive PLC Scope', shortLabel: 'AUGER SCOPE', primaryTarget: 'drop_targets', requiredHits: 3, actionVerb: 'HIT' },
        { id: 'prep_intel', label: 'Dust Hazard Threat Intel', shortLabel: 'HAZARD INTEL', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN' },
        { id: 'prep_som', label: 'Batch Isolation Plan', shortLabel: 'BATCH PLAN', primaryTarget: 'ramp', requiredHits: 1, actionVerb: 'CLIMB' },
        { id: 'prep_risk', label: 'Dust Explosion Safety ROE', shortLabel: 'DUST SAFETY', primaryTarget: 'armory_door', requiredHits: 1, actionVerb: 'CHECK' },
      ],
      exec: [
        { id: 'exec_connect', label: 'Silo Telemetry Uplink', shortLabel: 'SILO UPLINK', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'ENTER' },
        { id: 'exec_onsite_kit', label: 'Temp Probe Calibration', shortLabel: 'TEMP PROBES', primaryTarget: 'bumpers', requiredHits: 5, actionVerb: 'HIT' },
        { id: 'exec_mitre_list', label: 'GRAIN SILO: Safeguard Silo Temp Limits', shortLabel: 'TTP T0879', primaryTarget: 'ramp', requiredHits: 2, actionVerb: 'CLIMB', mitreCode: 'T0879' },
        { id: 'exec_task_complete', label: 'Lock Auger Speed Parameters', shortLabel: 'TASK T0836', primaryTarget: 'capture_or_boss', requiredHits: 2, actionVerb: 'PLAY', mitreCode: 'T0836' },
        { id: 'exec_doc_findings', label: 'Doc T0879 Safety Log', shortLabel: 'DOC T0879', primaryTarget: 'center_pocket', requiredHits: 2, actionVerb: 'ENTER', mitreCode: 'T0879' },
      ],
      post: [
        { id: 'post_outbrief', label: 'Mill Safety Outbrief', shortLabel: 'MILL BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR', timeLimitMs: 28_000 },
        { id: 'post_draft_report', label: 'Draft Safety-Trip Report', shortLabel: 'SAFETY DRAFT', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT', timeLimitMs: 28_000 },
        { id: 'post_recommendations', label: 'Auger Interlock Recs', shortLabel: 'RECOMMENDATIONS', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE', timeLimitMs: 26_000 },
        { id: 'post_submit_final', label: 'Seal Grain Mill Logs', shortLabel: 'SEAL LOGS', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'LOCK', timeLimitMs: 26_000 },
      ],
    },
  },
  {
    id: 'cargo_terminal',
    icon: '⚓',
    name: 'Cargo Terminal / Crane Operations',
    shortName: 'CARGO CRANE',
    hudTag: 'CARGO OPS',
    marqueeLabel: 'CARGO CRANE TERMINAL',
    tagline: 'Gantry cranes, container yard telemetry & maritime OT links.',
    palette: {
      accentPrimary: '#F07D42',
      accentPrimaryDark: '#994317',
      accentSecondary: '#7EA8BE',
      accentSecondaryDark: '#3B5E70',
      charge: '#FFB873',
      chargeDark: '#995A1E',
      chargeFoam: '#FFF0E0',
      bgTop: '#2C343E',
      bgBottom: '#151A20',
      accentGlow: 'rgba(240, 125, 66, 0.38)',
    },
    execMitreTasks: [
      { code: 'T0826', task: 'Stabilize Gantry Yard Link', docLabel: 'Doc T0826 Crane Downtime' },
      { code: 'T0882', task: 'Halt Manifest Telemetry Leak', docLabel: 'Doc T0882 Exfil Traces' },
      { code: 'T0882', task: 'Compile Port OT TTP Report', docLabel: 'Doc T0826/T0882 Brief' },
    ],
    missionProfile: {
      prep: [
        { id: 'prep_kit', label: 'Port Crane Telemetry Kit', shortLabel: 'PORT KIT', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT' },
        { id: 'prep_travel', label: 'Container Yard Survey', shortLabel: 'YARD SURVEY', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE' },
        { id: 'prep_intro_call', label: 'Berth Control Brief', shortLabel: 'BERTH BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR' },
        { id: 'prep_scoping', label: 'Gantry Crane Scope', shortLabel: 'CRANE SCOPE', primaryTarget: 'ramp', requiredHits: 2, actionVerb: 'CLIMB' },
        { id: 'prep_intel', label: 'Maritime OT Link Intel', shortLabel: 'LINK INTEL', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN' },
        { id: 'prep_som', label: 'Gantry Lockout Plan', shortLabel: 'GANTRY PLAN', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'ENTER' },
        { id: 'prep_risk', label: 'Port Safety & ROE Check', shortLabel: 'PORT ROE', primaryTarget: 'armory_door', requiredHits: 1, actionVerb: 'CHECK' },
      ],
      exec: [
        { id: 'exec_connect', label: 'Gantry Radio Uplink', shortLabel: 'CRANE UPLINK', primaryTarget: 'skyway_ramp', requiredHits: 2, actionVerb: 'RIDE' },
        { id: 'exec_onsite_kit', label: 'Yard Switchgear Tap', shortLabel: 'YARD TAP', primaryTarget: 'armory_door', requiredHits: 1, actionVerb: 'CHECK' },
        { id: 'exec_mitre_list', label: 'CARGO CRANE: Stabilize Gantry Yard Link', shortLabel: 'TTP T0826', primaryTarget: 'bumpers', requiredHits: 5, actionVerb: 'HIT', mitreCode: 'T0826' },
        { id: 'exec_task_complete', label: 'Halt Manifest Telemetry Leak', shortLabel: 'TASK T0882', primaryTarget: 'capture_or_boss', requiredHits: 2, actionVerb: 'PLAY', mitreCode: 'T0882' },
        { id: 'exec_doc_findings', label: 'Doc T0826/T0882 Brief', shortLabel: 'DOC T0882', primaryTarget: 'ramp', requiredHits: 2, actionVerb: 'CLIMB', mitreCode: 'T0882' },
      ],
      post: [
        { id: 'post_outbrief', label: 'Port Authority Outbrief', shortLabel: 'PORT BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR', timeLimitMs: 28_000 },
        { id: 'post_draft_report', label: 'Draft Yard OT Findings', shortLabel: 'YARD DRAFT', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE', timeLimitMs: 28_000 },
        { id: 'post_recommendations', label: 'Crane Bus Hardening Recs', shortLabel: 'RECOMMENDATIONS', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT', timeLimitMs: 26_000 },
        { id: 'post_submit_final', label: 'Submit Port OT Report', shortLabel: 'SUBMIT PORT', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'LOCK', timeLimitMs: 26_000 },
      ],
    },
  },
] as const;

export function getOtIcsSiteSpec(siteId: OtIcsSiteId): OtIcsSiteSpec {
  return OT_ICS_SITES.find((s) => s.id === siteId) ?? OT_ICS_SITES[0];
}

export interface MockScenarioSpec {
  readonly id: MockScenarioId;
  readonly icon: string;
  readonly name: string;
  readonly shortName: string;
  readonly domainLabel: string;
  readonly hudTag: string;
  readonly marqueeLabel: string;
  readonly tagline: string;
  readonly accentColor: string;
  readonly accentDark: string;
  readonly mitreCodes: readonly [MitreTCodeId, MitreTCodeId];
  readonly missionProfile: OtIcsMissionProfile;
}

export const DEFAULT_MOCK_SCENARIO_ID: MockScenarioId = 'mock_hunt';

export const MOCK_MISSION_SCENARIOS: readonly MockScenarioSpec[] = [
  {
    id: 'mock_hunt',
    icon: '◎',
    name: 'MOCK HUNT',
    shortName: 'MOCK HUNT',
    domainLabel: 'PROACTIVE THREAT HUNTING',
    hudTag: 'SIM HUNT',
    marqueeLabel: 'SIM 01 // MOCK HUNT',
    tagline: 'Dress-rehearsal beacon & discovery hunt with purple-team injects.',
    accentColor: '#3EC4D4',
    accentDark: '#1A6875',
    mitreCodes: ['T1087', 'T1018'],
    missionProfile: {
      prep: [
        { id: 'prep_kit', label: 'Range Telemetry Kit', shortLabel: 'RANGE KIT', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT' },
        { id: 'prep_travel', label: 'Cyber Range Check-In', shortLabel: 'RANGE IN', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN' },
        { id: 'prep_intro_call', label: 'White-Cell Kickoff Brief', shortLabel: 'CELL BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR' },
        { id: 'prep_scoping', label: 'Hunt Hypothesis Scope', shortLabel: 'HUNT SCOPE', primaryTarget: 'bumpers', requiredHits: 4, actionVerb: 'HIT' },
        { id: 'prep_intel', label: 'OpFor Beacon Intel', shortLabel: 'INTEL BRIEF', primaryTarget: 'ramp', requiredHits: 1, actionVerb: 'RIDE' },
        { id: 'prep_som', label: 'Hunt Maneuver Plan', shortLabel: 'MANEUVER', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'ENTER' },
        { id: 'prep_risk', label: 'Range ROE Safety Check', shortLabel: 'ROE CHECK', primaryTarget: 'armory_door', requiredHits: 1, actionVerb: 'CHECK' },
      ],
      exec: [
        { id: 'exec_connect', label: 'SIEM Sim Feed Uplink', shortLabel: 'FEED LINK', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE' },
        { id: 'exec_onsite_kit', label: 'Sensor Replay Calibration', shortLabel: 'REPLAY CAL', primaryTarget: 'drop_targets', requiredHits: 3, actionVerb: 'HIT' },
        { id: 'exec_mitre_list', label: 'MOCK HUNT: Account Discovery Sweep', shortLabel: 'TTP T1087', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN', mitreCode: 'T1087' },
        { id: 'exec_task_complete', label: 'Remote System Discovery Drill', shortLabel: 'TASK T1018', primaryTarget: 'capture_or_boss', requiredHits: 2, actionVerb: 'PLAY', mitreCode: 'T1018' },
        { id: 'exec_doc_findings', label: 'Doc T1087/T1018 Hunt Notes', shortLabel: 'DOC T1087', primaryTarget: 'center_pocket', requiredHits: 2, actionVerb: 'ENTER', mitreCode: 'T1087' },
      ],
      post: [
        { id: 'post_outbrief', label: 'White-Cell Hunt Outbrief', shortLabel: 'OUT BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR', timeLimitMs: 28_000 },
        { id: 'post_draft_report', label: 'Draft Hunt Telemetry Report', shortLabel: 'DRAFT RPT', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT', timeLimitMs: 28_000 },
        { id: 'post_recommendations', label: 'Sigma Rule Tuning Recs', shortLabel: 'RECOMMENDATIONS', primaryTarget: 'ramp', requiredHits: 1, actionVerb: 'RIDE', timeLimitMs: 26_000 },
        { id: 'post_submit_final', label: 'Submit Hunt AAR Sign-Off', shortLabel: 'SUBMIT AAR', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'LOCK', timeLimitMs: 26_000 },
      ],
    },
  },
  {
    id: 'mock_pentest',
    icon: '⚔',
    name: 'MOCK PENTEST',
    shortName: 'MOCK PENTEST',
    domainLabel: 'OFFENSIVE OPS REHEARSAL',
    hudTag: 'SIM RED',
    marqueeLabel: 'SIM 02 // MOCK PENTEST',
    tagline: 'Red-cell AD attack path, spray & Kerberos ticket validation drill.',
    accentColor: '#F2643B',
    accentDark: '#8F3219',
    mitreCodes: ['T1110', 'T1558'],
    missionProfile: {
      prep: [
        { id: 'prep_kit', label: 'Red-Cell Staging Rig', shortLabel: 'RED RIG', primaryTarget: 'armory_door', requiredHits: 1, actionVerb: 'CHECK' },
        { id: 'prep_travel', label: 'Target Range VPN Pivot', shortLabel: 'VPN PIVOT', primaryTarget: 'ramp', requiredHits: 2, actionVerb: 'RIDE' },
        { id: 'prep_intro_call', label: 'Deconfliction Kickoff', shortLabel: 'DECONFLICT', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR' },
        { id: 'prep_scoping', label: 'Attack Surface Scope', shortLabel: 'OP SCOPE', primaryTarget: 'bumpers', requiredHits: 4, actionVerb: 'HIT' },
        { id: 'prep_intel', label: 'AD Graph Intel Review', shortLabel: 'AD INTEL', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN' },
        { id: 'prep_som', label: 'Exploit Chain Plan', shortLabel: 'CHAIN PLAN', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE' },
        { id: 'prep_risk', label: 'Lockout Threshold ROE', shortLabel: 'LOCK ROE', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT' },
      ],
      exec: [
        { id: 'exec_connect', label: 'C2 Redirector Range Link', shortLabel: 'C2 UPLINK', primaryTarget: 'ramp', requiredHits: 2, actionVerb: 'RIDE' },
        { id: 'exec_onsite_kit', label: 'Caldera / Atomic Inject', shortLabel: 'INJECT RUN', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'ENTER' },
        { id: 'exec_mitre_list', label: 'MOCK PENTEST: Brute Force Spray Drill', shortLabel: 'TTP T1110', primaryTarget: 'drop_targets', requiredHits: 3, actionVerb: 'HIT', mitreCode: 'T1110' },
        { id: 'exec_task_complete', label: 'Kerberos Ticket Abuse Sim', shortLabel: 'TASK T1558', primaryTarget: 'capture_or_boss', requiredHits: 2, actionVerb: 'PLAY', mitreCode: 'T1558' },
        { id: 'exec_doc_findings', label: 'Doc T1110/T1558 Proof', shortLabel: 'DOC T1558', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE', mitreCode: 'T1558' },
      ],
      post: [
        { id: 'post_outbrief', label: 'Purple-Team Outbrief', shortLabel: 'OUT BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR', timeLimitMs: 28_000 },
        { id: 'post_draft_report', label: 'Draft Attack Path Report', shortLabel: 'DRAFT RPT', primaryTarget: 'ramp', requiredHits: 1, actionVerb: 'RIDE', timeLimitMs: 28_000 },
        { id: 'post_recommendations', label: 'Identity Hardening Recs', shortLabel: 'RECOMMENDATIONS', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN', timeLimitMs: 26_000 },
        { id: 'post_submit_final', label: 'Submit Pentest AAR', shortLabel: 'SUBMIT AAR', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'LOCK', timeLimitMs: 26_000 },
      ],
    },
  },
  {
    id: 'mock_ir',
    icon: '⚡',
    name: 'MOCK IR',
    shortName: 'MOCK IR',
    domainLabel: 'INCIDENT RESPONSE DRILL',
    hudTag: 'SIM IR',
    marqueeLabel: 'SIM 03 // MOCK IR',
    tagline: 'Live-fire tabletop & containment drill targeting persistence & evasion.',
    accentColor: '#F2C94C',
    accentDark: '#997A1A',
    mitreCodes: ['T1547', 'T1027'],
    missionProfile: {
      prep: [
        { id: 'prep_kit', label: 'DFIR Fly-Away Sim Kit', shortLabel: 'DFIR KIT', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN' },
        { id: 'prep_travel', label: 'War-Room Comms Check', shortLabel: 'COMMS IN', primaryTarget: 'bumpers', requiredHits: 3, actionVerb: 'HIT' },
        { id: 'prep_intro_call', label: 'Incident Commander Brief', shortLabel: 'IC BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR' },
        { id: 'prep_scoping', label: 'Blast Radius Triage', shortLabel: 'TRIAGE', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT' },
        { id: 'prep_intel', label: 'Payload IOC Briefing', shortLabel: 'IOC INTEL', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'ENTER' },
        { id: 'prep_som', label: 'Containment Playbook', shortLabel: 'CONTAIN', primaryTarget: 'ramp', requiredHits: 1, actionVerb: 'RIDE' },
        { id: 'prep_risk', label: 'Evidence Handling ROE', shortLabel: 'CUSTODY', primaryTarget: 'armory_door', requiredHits: 1, actionVerb: 'CHECK' },
      ],
      exec: [
        { id: 'exec_connect', label: 'EDR Quarantine Sim Link', shortLabel: 'EDR LINK', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE' },
        { id: 'exec_onsite_kit', label: 'Volatile Triage Capture', shortLabel: 'RAM TRIAGE', primaryTarget: 'bumpers', requiredHits: 5, actionVerb: 'HIT' },
        { id: 'exec_mitre_list', label: 'MOCK IR: Boot Persistence Drill', shortLabel: 'TTP T1547', primaryTarget: 'drop_targets', requiredHits: 3, actionVerb: 'HIT', mitreCode: 'T1547' },
        { id: 'exec_task_complete', label: 'Deobfuscate Payload Sim', shortLabel: 'TASK T1027', primaryTarget: 'capture_or_boss', requiredHits: 2, actionVerb: 'PLAY', mitreCode: 'T1027' },
        { id: 'exec_doc_findings', label: 'Doc T1547/T1027 Timeline', shortLabel: 'DOC T1027', primaryTarget: 'center_pocket', requiredHits: 2, actionVerb: 'ENTER', mitreCode: 'T1027' },
      ],
      post: [
        { id: 'post_outbrief', label: 'Exec Tabletop Outbrief', shortLabel: 'OUT BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR', timeLimitMs: 28_000 },
        { id: 'post_draft_report', label: 'Draft Incident Timeline', shortLabel: 'TIMELINE', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN', timeLimitMs: 28_000 },
        { id: 'post_recommendations', label: 'Playbook Gap Recs', shortLabel: 'RECOMMENDATIONS', primaryTarget: 'bumpers', requiredHits: 4, actionVerb: 'HIT', timeLimitMs: 26_000 },
        { id: 'post_submit_final', label: 'Seal IR Drill AAR', shortLabel: 'SEAL AAR', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'LOCK', timeLimitMs: 26_000 },
      ],
    },
  },
  {
    id: 'mock_ot',
    icon: '⊞',
    name: 'MOCK OT / ICS',
    shortName: 'MOCK OT/ICS',
    domainLabel: 'SCADA / ICS SIM RANGE',
    hudTag: 'SIM OT',
    marqueeLabel: 'SIM 04 // MOCK OT/ICS',
    tagline: 'Digital-twin SCADA range validating passive discovery & safety.',
    accentColor: '#72D9E6',
    accentDark: '#266B7A',
    mitreCodes: ['T0846', 'T0801'],
    missionProfile: {
      prep: [
        { id: 'prep_kit', label: 'Digital-Twin TAP Kit', shortLabel: 'TAP KIT', primaryTarget: 'bumpers', requiredHits: 3, actionVerb: 'HIT' },
        { id: 'prep_travel', label: 'Lab DMZ Jump Check', shortLabel: 'DMZ JUMP', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE' },
        { id: 'prep_intro_call', label: 'Safety Officer Brief', shortLabel: 'SAFE BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR' },
        { id: 'prep_scoping', label: 'Purdue Level 1-2 Scope', shortLabel: 'ICS SCOPE', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT' },
        { id: 'prep_intel', label: 'ICS Twin Baseline Intel', shortLabel: 'ICS INTEL', primaryTarget: 'spinner_orbit', requiredHits: 2, actionVerb: 'SPIN' },
        { id: 'prep_som', label: 'Safe-State Fallback Plan', shortLabel: 'FAILSAFE', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'ENTER' },
        { id: 'prep_risk', label: 'Zero-Disruption ROE', shortLabel: 'OT ROE', primaryTarget: 'armory_door', requiredHits: 1, actionVerb: 'CHECK' },
      ],
      exec: [
        { id: 'exec_connect', label: 'Twin Historian Bus Link', shortLabel: 'BUS LINK', primaryTarget: 'ramp', requiredHits: 2, actionVerb: 'RIDE' },
        { id: 'exec_onsite_kit', label: 'Modbus Sim Frame Tap', shortLabel: 'FRAME TAP', primaryTarget: 'armory_door', requiredHits: 1, actionVerb: 'CHECK' },
        { id: 'exec_mitre_list', label: 'MOCK OT: Remote ICS Discovery', shortLabel: 'TTP T0846', primaryTarget: 'spinner_orbit', requiredHits: 3, actionVerb: 'SPIN', mitreCode: 'T0846' },
        { id: 'exec_task_complete', label: 'Monitor Process State Sim', shortLabel: 'TASK T0801', primaryTarget: 'capture_or_boss', requiredHits: 2, actionVerb: 'PLAY', mitreCode: 'T0801' },
        { id: 'exec_doc_findings', label: 'Doc T0846/T0801 Twin Log', shortLabel: 'DOC T0801', primaryTarget: 'drop_targets', requiredHits: 3, actionVerb: 'HIT', mitreCode: 'T0801' },
      ],
      post: [
        { id: 'post_outbrief', label: 'Plant Sim Outbrief', shortLabel: 'OUT BRIEF', primaryTarget: 'rollovers', requiredHits: 1, actionVerb: 'CLEAR', timeLimitMs: 28_000 },
        { id: 'post_draft_report', label: 'Draft Twin Safety Report', shortLabel: 'DRAFT RPT', primaryTarget: 'skyway_ramp', requiredHits: 1, actionVerb: 'RIDE', timeLimitMs: 28_000 },
        { id: 'post_recommendations', label: 'Diode & Monitor Recs', shortLabel: 'RECOMMENDATIONS', primaryTarget: 'drop_targets', requiredHits: 2, actionVerb: 'HIT', timeLimitMs: 26_000 },
        { id: 'post_submit_final', label: 'Submit OT Range AAR', shortLabel: 'SUBMIT AAR', primaryTarget: 'center_pocket', requiredHits: 1, actionVerb: 'LOCK', timeLimitMs: 26_000 },
      ],
    },
  },
] as const;

export function isMockScenarioId(value: unknown): value is MockScenarioId {
  return (
    value === 'mock_hunt' ||
    value === 'mock_pentest' ||
    value === 'mock_ir' ||
    value === 'mock_ot'
  );
}

export function getMockScenarioSpec(scenarioId: MockScenarioId): MockScenarioSpec {
  return MOCK_MISSION_SCENARIOS.find((s) => s.id === scenarioId) ?? MOCK_MISSION_SCENARIOS[0];
}

export interface MissionObjectiveSpec {
  readonly id: string;
  readonly phase: 'PREP' | 'EXEC' | 'POST_MISSION';
  readonly index: number;
  readonly label: string;
  readonly shortLabel: string;
  readonly primaryTarget: PinballTargetKind;
  readonly targetHint: string;
  readonly actionInstruction: string;
  readonly requiredHits: number;
  readonly timeLimitMs?: number;
  readonly mitreCode?: MitreTCodeId;
}

export interface ToolsetPerkSpec {
  readonly id: ToolsetPerkId;
  readonly name: string;
  readonly shortTag: string;
  readonly category: 'CORE' | 'OFFENSIVE' | 'DEFENSIVE' | 'FORENSIC';
  readonly cost: number;
  readonly description: string;
  readonly allowedTables: readonly ActiveCptTableId[];
}

export const BASE_EQUIPPED_PERKS = 4;
export const MAX_EQUIPPED_PERKS = 8;
export const EQUIP_SLOT_UPGRADE_COSTS: readonly number[] = [2000, 3500, 5000, 7000];

export function getMaxPossibleEquipSlots(tableId: string): number {
  return Math.min(MAX_EQUIPPED_PERKS, Math.max(BASE_EQUIPPED_PERKS, getPerksForTable(tableId).length));
}

export const TOOLSET_PERK_CATALOG: readonly ToolsetPerkSpec[] = [
  // Core 4 — available on all 5 active missions
  {
    id: 'fly_away_kit',
    name: 'FLY-AWAY KIT',
    shortTag: 'KIT',
    category: 'CORE',
    cost: 700,
    description: 'Pre-completes Prep 1 (Kit Prep) on launch & +5s Ball Saver',
    allowedTables: ['table1', 'table2', 'table3', 'table4', 'table5'],
  },
  {
    id: 'nodes',
    name: 'NODES',
    shortTag: 'NODE',
    category: 'CORE',
    cost: 900,
    description: '+35% spinner/orbit energy charge rate for Kickbacks',
    allowedTables: ['table1', 'table2', 'table3', 'table4', 'table5'],
  },
  {
    id: 'laptops',
    name: 'LAPTOPS',
    shortTag: 'LAP',
    category: 'CORE',
    cost: 1050,
    description: '+5s extra time on every Timed Post-Mission stage',
    allowedTables: ['table1', 'table2', 'table3', 'table4', 'table5'],
  },
  {
    id: 'wireguard_keys',
    name: 'WIREGUARD KEYS',
    shortTag: 'WG',
    category: 'CORE',
    cost: 1400,
    description: 'Auto-primes Kickback shield to 60% & widens Center Pin (+2px)',
    allowedTables: ['table1', 'table2', 'table3', 'table4', 'table5'],
  },
  // Threat Hunting (table1) + IR (table3) + Mock Mission (table4) + OT (table5)
  {
    id: 'sensors',
    name: 'SENSORS',
    shortTag: 'SENS',
    category: 'DEFENSIVE',
    cost: 950,
    description: '+1.5s Combo window & +1 bonus pip on Exec detection steps',
    allowedTables: ['table1', 'table3', 'table4', 'table5'],
  },
  {
    id: 'siem',
    name: 'SIEM',
    shortTag: 'SIEM',
    category: 'DEFENSIVE',
    cost: 1600,
    description: '+8s Capture/TTP encounter timer & +25% primary-shot bonus',
    allowedTables: ['table1', 'table3', 'table4', 'table5'],
  },
  // Incident Response (table3) + Mock Mission (table4) + OT (table5)
  {
    id: 'disk_imaging',
    name: 'WRITE-BLOCKER RIG',
    shortTag: 'WBLK',
    category: 'FORENSIC',
    cost: 1500,
    description: '+20% evidence/capture pts, +1 Doc Findings pip & save pulse',
    allowedTables: ['table3', 'table4', 'table5'],
  },
  {
    id: 'forensic_node',
    name: 'FORENSIC NODE',
    shortTag: 'FRNS',
    category: 'FORENSIC',
    cost: 1950,
    description: '+1 AAR Positive Outcome after Exec & +5s Draft Report timer',
    allowedTables: ['table3', 'table4', 'table5'],
  },
  // Pentesting (table2) + Mock Mission (table4) + OT (table5)
  {
    id: 'kali',
    name: 'KALI',
    shortTag: 'KALI',
    category: 'OFFENSIVE',
    cost: 1300,
    description: '1.25x Mission Credits earned across shots & objectives',
    allowedTables: ['table2', 'table4', 'table5'],
  },
  {
    id: 'nmap',
    name: 'NMAP',
    shortTag: 'NMAP',
    category: 'OFFENSIVE',
    cost: 1650,
    description: 'Full Crew Rollover sync grants +1 bonus pip to active objective',
    allowedTables: ['table2', 'table4', 'table5'],
  },
  {
    id: 'metasploit',
    name: 'METASPLOIT',
    shortTag: 'MSF',
    category: 'OFFENSIVE',
    cost: 2100,
    description: '+1 Boss Arena hit damage & 1.35x bumper/drop-target pts',
    allowedTables: ['table2', 'table4', 'table5'],
  },
  {
    id: 'c2_framework',
    name: 'C2 FRAMEWORK',
    shortTag: 'C2',
    category: 'OFFENSIVE',
    cost: 2650,
    description: '+1 ROE nudge buffer pip & +15% all-score bonus',
    allowedTables: ['table2', 'table4', 'table5'],
  },
] as const;

export function getPerksForTable(tableId: string): ToolsetPerkSpec[] {
  return TOOLSET_PERK_CATALOG.filter((p) =>
    (p.allowedTables as readonly string[]).includes(tableId),
  );
}

export function getPerkSpec(id: ToolsetPerkId): ToolsetPerkSpec | undefined {
  return TOOLSET_PERK_CATALOG.find((p) => p.id === id);
}

interface TableExecTaskDef {
  readonly listCode: MitreTCodeId;
  readonly listLabel: string;
  readonly taskCode: MitreTCodeId;
  readonly taskLabel: string;
  readonly docCode: MitreTCodeId;
  readonly docLabel: string;
}

const EXEC_TASKS_BY_TABLE: Record<
  Exclude<ActiveCptTableId, 'table4' | 'table5'>,
  TableExecTaskDef
> = {
  table1: {
    listCode: 'T1071',
    listLabel: 'MITRE TTP List: C2 Beacons',
    taskCode: 'T1055',
    taskLabel: 'Hunt Process Injection',
    docCode: 'T1041',
    docLabel: 'Doc Findings: T1071/T1041',
  },
  table2: {
    listCode: 'T1595',
    listLabel: 'MITRE TTP List: Recon Scan',
    taskCode: 'T1190',
    taskLabel: 'Exploit Edge Surface',
    docCode: 'T1003',
    docLabel: 'Doc Findings: T1190/T1003',
  },
  table3: {
    listCode: 'T1486',
    listLabel: 'MITRE TTP List: Ransomware',
    taskCode: 'T1562',
    taskLabel: 'Contain Impaired Defenses',
    docCode: 'T1070',
    docLabel: 'Doc Findings: T1486/T1070',
  },
};

export function buildMissionQueue(
  tableId: ActiveCptTableId,
  otSiteId: OtIcsSiteId = 'power_plant',
  mockScenarioId: MockScenarioId = DEFAULT_MOCK_SCENARIO_ID,
): MissionObjectiveSpec[] {
  const labels = TABLE_FEATURE_LABELS[tableId];
  const makeStep = (
    step: Omit<MissionObjectiveSpec, 'targetHint' | 'actionInstruction'>,
    actionInstruction?: string,
  ): MissionObjectiveSpec => {
    const hint = labels[step.primaryTarget];
    return {
      ...step,
      targetHint: hint,
      actionInstruction: actionInstruction ?? `SHOOT ${hint}`,
    };
  };

  const buildProfiledQueue = (profile: OtIcsMissionProfile): MissionObjectiveSpec[] => {
    const buildPhase = (
      templates: readonly OtMissionStepTemplate[],
      phase: 'PREP' | 'EXEC' | 'POST_MISSION',
      startIndex: number,
    ): MissionObjectiveSpec[] =>
      templates.map((tpl, offset) => {
        const hint = labels[tpl.primaryTarget];
        const countSuffix =
          tpl.requiredHits > 1 && tpl.primaryTarget !== 'capture_or_boss'
            ? ` ${tpl.requiredHits}X`
            : '';
        return {
          id: tpl.id,
          phase,
          index: startIndex + offset,
          label: tpl.label,
          shortLabel: tpl.shortLabel,
          primaryTarget: tpl.primaryTarget,
          targetHint: hint,
          actionInstruction: `${tpl.actionVerb} ${hint}${countSuffix}`,
          requiredHits: tpl.requiredHits,
          ...(tpl.timeLimitMs !== undefined ? { timeLimitMs: tpl.timeLimitMs } : {}),
          ...(tpl.mitreCode !== undefined ? { mitreCode: tpl.mitreCode } : {}),
        };
      });

    return [
      ...buildPhase(profile.prep, 'PREP', 0),
      ...buildPhase(profile.exec, 'EXEC', 7),
      ...buildPhase(profile.post, 'POST_MISSION', 12),
    ];
  };

  if (tableId === 'table4') {
    return buildProfiledQueue(getMockScenarioSpec(mockScenarioId).missionProfile);
  }

  if (tableId === 'table5') {
    return buildProfiledQueue(getOtIcsSiteSpec(otSiteId).missionProfile);
  }

  const prepSteps: MissionObjectiveSpec[] = [
    makeStep(
      {
        id: 'prep_kit',
        phase: 'PREP',
        index: 0,
        label: 'Kit Prep',
        shortLabel: 'KIT PREP',
        primaryTarget: 'drop_targets',
        requiredHits: 2,
      },
      `HIT ${labels.drop_targets} 2X`,
    ),
    makeStep(
      {
        id: 'prep_travel',
        phase: 'PREP',
        index: 1,
        label: 'Travel Prep',
        shortLabel: 'TRAVEL PREP',
        primaryTarget: 'spinner_orbit',
        requiredHits: 2,
      },
      `SPIN ${labels.spinner_orbit} 2X`,
    ),
    makeStep(
      {
        id: 'prep_intro_call',
        phase: 'PREP',
        index: 2,
        label: 'Intro Call w/ Affected Company',
        shortLabel: 'INTRO CALL',
        primaryTarget: 'rollovers',
        requiredHits: 1,
      },
      `CLEAR ${labels.rollovers}`,
    ),
    makeStep(
      {
        id: 'prep_scoping',
        phase: 'PREP',
        index: 3,
        label: 'Scoping Call',
        shortLabel: 'SCOPING CALL',
        primaryTarget: 'bumpers',
        requiredHits: 4,
      },
      `HIT ${labels.bumpers} 4X`,
    ),
    makeStep(
      {
        id: 'prep_intel',
        phase: 'PREP',
        index: 4,
        label: 'Intel Report',
        shortLabel: 'INTEL REPORT',
        primaryTarget: 'ramp',
        requiredHits: 1,
      },
      `CLIMB ${labels.ramp}`,
    ),
    makeStep(
      {
        id: 'prep_som',
        phase: 'PREP',
        index: 5,
        label: 'Scheme of Maneuver',
        shortLabel: 'MANEUVER',
        primaryTarget: 'center_pocket',
        requiredHits: 1,
      },
      `ENTER ${labels.center_pocket}`,
    ),
    makeStep(
      {
        id: 'prep_risk',
        phase: 'PREP',
        index: 6,
        label: 'Risk Assessment',
        shortLabel: 'RISK ASSESS',
        primaryTarget: 'armory_door',
        requiredHits: 1,
      },
      `CHECK ${labels.armory_door}`,
    ),
  ];

  const t = EXEC_TASKS_BY_TABLE[tableId];
  const listCode = t.listCode;
  const listLabel = t.listLabel;
  const taskCode = t.taskCode;
  const taskLabel = t.taskLabel;
  const docCode = t.docCode;
  const docLabel = t.docLabel;

  const execSteps: MissionObjectiveSpec[] = [
    makeStep(
      {
        id: 'exec_connect',
        phase: 'EXEC',
        index: 7,
        label: 'Travel / Remote Connection',
        shortLabel: 'REMOTE CONN',
        primaryTarget: 'skyway_ramp',
        requiredHits: 1,
      },
      `RIDE ${labels.skyway_ramp}`,
    ),
    makeStep(
      {
        id: 'exec_onsite_kit',
        phase: 'EXEC',
        index: 8,
        label: 'Onsite Kit Setup',
        shortLabel: 'ONSITE KIT',
        primaryTarget: 'drop_targets',
        requiredHits: 3,
      },
      `HIT ${labels.drop_targets} 3X`,
    ),
    makeStep(
      {
        id: 'exec_mitre_list',
        phase: 'EXEC',
        index: 9,
        label: listLabel,
        shortLabel: `TTP ${listCode}`,
        primaryTarget: 'spinner_orbit',
        requiredHits: 2,
        mitreCode: listCode,
      },
      `SPIN ${labels.spinner_orbit} 2X`,
    ),
    makeStep(
      {
        id: 'exec_task_complete',
        phase: 'EXEC',
        index: 10,
        label: taskLabel,
        shortLabel: `TASK ${taskCode}`,
        primaryTarget: 'capture_or_boss',
        requiredHits: 2,
        mitreCode: taskCode,
      },
      `PLAY ${labels.capture_or_boss}`,
    ),
    makeStep(
      {
        id: 'exec_doc_findings',
        phase: 'EXEC',
        index: 11,
        label: docLabel,
        shortLabel: `DOC ${docCode}`,
        primaryTarget: 'center_pocket',
        requiredHits: 2,
        mitreCode: docCode,
      },
      `ENTER ${labels.center_pocket} 2X`,
    ),
  ];

  const postSteps: MissionObjectiveSpec[] = [
    makeStep(
      {
        id: 'post_outbrief',
        phase: 'POST_MISSION',
        index: 12,
        label: 'Mission Out Brief',
        shortLabel: 'OUT BRIEF',
        primaryTarget: 'rollovers',
        requiredHits: 1,
        timeLimitMs: 28_000,
      },
      `CLEAR ${labels.rollovers}`,
    ),
    makeStep(
      {
        id: 'post_draft_report',
        phase: 'POST_MISSION',
        index: 13,
        label: 'Draft Report of Findings',
        shortLabel: 'DRAFT RPT',
        primaryTarget: 'drop_targets',
        requiredHits: 2,
        timeLimitMs: 28_000,
      },
      `HIT ${labels.drop_targets} 2X`,
    ),
    makeStep(
      {
        id: 'post_recommendations',
        phase: 'POST_MISSION',
        index: 14,
        label: 'Make Recommendations',
        shortLabel: 'RECOMMENDATIONS',
        primaryTarget: 'ramp',
        requiredHits: 1,
        timeLimitMs: 26_000,
      },
      `CLIMB ${labels.ramp}`,
    ),
    makeStep(
      {
        id: 'post_submit_final',
        phase: 'POST_MISSION',
        index: 15,
        label: 'Submit Final Report',
        shortLabel: 'SUBMIT RPT',
        primaryTarget: 'center_pocket',
        requiredHits: 1,
        timeLimitMs: 26_000,
      },
      `LOCK ${labels.center_pocket}`,
    ),
  ];

  return [...prepSteps, ...execSteps, ...postSteps];
}

export const GRADE_RANK: Record<LogGrade, number> = {
  S: 4,
  A: 3,
  B: 2,
  C: 1,
};

export function compareGrades(a: LogGrade | null, b: LogGrade | null): number {
  const ra = a ? GRADE_RANK[a] : 0;
  const rb = b ? GRADE_RANK[b] : 0;
  return ra - rb;
}
