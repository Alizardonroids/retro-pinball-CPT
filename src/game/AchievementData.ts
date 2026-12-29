import type { ActiveCptTableId, MitreTCodeId, OtIcsSiteId } from '../config/cptConfig';

export type AchievementCategory =
  | 'threat_hunting'
  | 'pentesting'
  | 'incident_response'
  | 'ot_ics';

export type AchievementTier = 'bronze' | 'silver' | 'gold';

export type AchievementId = MitreTCodeId;

export interface AchievementSpec {
  readonly id: AchievementId;
  readonly tCode: MitreTCodeId;
  readonly tactic: string;
  readonly name: string;
  readonly description: string;
  readonly category: AchievementCategory;
  readonly tier: AchievementTier;
  readonly rewardCredits: number;
  readonly target: number;
  readonly tableId: ActiveCptTableId;
  readonly otSiteId?: OtIcsSiteId;
}

export const ACHIEVEMENT_CATEGORIES: readonly { id: AchievementCategory; label: string }[] = [
  { id: 'threat_hunting', label: 'HUNT' },
  { id: 'pentesting', label: 'PENTEST' },
  { id: 'incident_response', label: 'IR' },
  { id: 'ot_ics', label: 'OT/ICS' },
];

export const ACHIEVEMENT_CATALOG: readonly AchievementSpec[] = [
  // Threat Hunting (table1) — 5 T-codes
  {
    id: 'T1071',
    tCode: 'T1071',
    tactic: 'COMMAND & CONTROL',
    name: 'T1071 · APP LAYER PROTO',
    description: 'Complete Threat Hunting Exec TTP list (C2 beacon hunt)',
    category: 'threat_hunting',
    tier: 'bronze',
    rewardCredits: 300,
    target: 1,
    tableId: 'table1',
  },
  {
    id: 'T1053',
    tCode: 'T1053',
    tactic: 'PERSISTENCE',
    name: 'T1053 · SCHEDULED TASK',
    description: 'Clear a Threat Hunting Capture/Boss encounter or 5x combo',
    category: 'threat_hunting',
    tier: 'bronze',
    rewardCredits: 300,
    target: 1,
    tableId: 'table1',
  },
  {
    id: 'T1055',
    tCode: 'T1055',
    tactic: 'DEFENSE EVASION',
    name: 'T1055 · PROCESS INJECTION',
    description: 'Complete Threat Hunting Execution task sweep',
    category: 'threat_hunting',
    tier: 'silver',
    rewardCredits: 500,
    target: 1,
    tableId: 'table1',
  },
  {
    id: 'T1021',
    tCode: 'T1021',
    tactic: 'LATERAL MOVEMENT',
    name: 'T1021 · REMOTE SERVICES',
    description: 'Reach Norming Crew Sync or defeat Threat Hunting Boss',
    category: 'threat_hunting',
    tier: 'silver',
    rewardCredits: 500,
    target: 1,
    tableId: 'table1',
  },
  {
    id: 'T1041',
    tCode: 'T1041',
    tactic: 'EXFILTRATION',
    name: 'T1041 · EXFIL OVER C2',
    description: 'Document Threat Hunting MITRE findings in Execution',
    category: 'threat_hunting',
    tier: 'gold',
    rewardCredits: 900,
    target: 1,
    tableId: 'table1',
  },

  // Pentesting (table2) — 5 T-codes
  {
    id: 'T1595',
    tCode: 'T1595',
    tactic: 'RECONNAISSANCE',
    name: 'T1595 · ACTIVE SCANNING',
    description: 'Complete Pentesting Exec TTP list (recon scan)',
    category: 'pentesting',
    tier: 'bronze',
    rewardCredits: 300,
    target: 1,
    tableId: 'table2',
  },
  {
    id: 'T1190',
    tCode: 'T1190',
    tactic: 'INITIAL ACCESS',
    name: 'T1190 · EXPLOIT PUBLIC APP',
    description: 'Complete Pentesting edge-surface validation task',
    category: 'pentesting',
    tier: 'silver',
    rewardCredits: 500,
    target: 1,
    tableId: 'table2',
  },
  {
    id: 'T1059',
    tCode: 'T1059',
    tactic: 'EXECUTION',
    name: 'T1059 · CMD & SCRIPTING',
    description: 'Defeat Pentesting Boss or score 25,000+ on Pentesting',
    category: 'pentesting',
    tier: 'silver',
    rewardCredits: 500,
    target: 1,
    tableId: 'table2',
  },
  {
    id: 'T1003',
    tCode: 'T1003',
    tactic: 'CREDENTIAL ACCESS',
    name: 'T1003 · CREDENTIAL DUMP',
    description: 'Document Pentesting credential findings in Execution',
    category: 'pentesting',
    tier: 'gold',
    rewardCredits: 900,
    target: 1,
    tableId: 'table2',
  },
  {
    id: 'T1078',
    tCode: 'T1078',
    tactic: 'DEFENSE EVASION',
    name: 'T1078 · VALID ACCOUNTS',
    description: 'Reach Performing Crew Sync on Pentesting',
    category: 'pentesting',
    tier: 'gold',
    rewardCredits: 900,
    target: 1,
    tableId: 'table2',
  },

  // Incident Response (table3) — 5 T-codes
  {
    id: 'T1486',
    tCode: 'T1486',
    tactic: 'IMPACT',
    name: 'T1486 · DATA ENCRYPTED',
    description: 'Complete IR Exec TTP list (ransomware triage)',
    category: 'incident_response',
    tier: 'bronze',
    rewardCredits: 300,
    target: 1,
    tableId: 'table3',
  },
  {
    id: 'T1562',
    tCode: 'T1562',
    tactic: 'DEFENSE EVASION',
    name: 'T1562 · IMPAIR DEFENSES',
    description: 'Complete IR impaired-defenses containment task',
    category: 'incident_response',
    tier: 'silver',
    rewardCredits: 500,
    target: 1,
    tableId: 'table3',
  },
  {
    id: 'T1490',
    tCode: 'T1490',
    tactic: 'IMPACT',
    name: 'T1490 · INHIBIT RECOVERY',
    description: 'Defeat IR Boss or clear a Capture encounter on IR',
    category: 'incident_response',
    tier: 'silver',
    rewardCredits: 500,
    target: 1,
    tableId: 'table3',
  },
  {
    id: 'T1070',
    tCode: 'T1070',
    tactic: 'DEFENSE EVASION',
    name: 'T1070 · INDICATOR REMOVAL',
    description: 'Document IR timeline & MITRE findings in Execution',
    category: 'incident_response',
    tier: 'gold',
    rewardCredits: 900,
    target: 1,
    tableId: 'table3',
  },
  {
    id: 'T1567',
    tCode: 'T1567',
    tactic: 'EXFILTRATION',
    name: 'T1567 · EXFIL OVER WEB',
    description: 'Score 25,000+ or reach Performing Sync on IR',
    category: 'incident_response',
    tier: 'gold',
    rewardCredits: 900,
    target: 1,
    tableId: 'table3',
  },

  // OT / ICS (table5) — 7 ICS T-codes across all 5 facilities
  {
    id: 'T0855',
    tCode: 'T0855',
    tactic: 'IMPAIR PROCESS CTRL',
    name: 'T0855 · UNAUTH CMD MSG',
    description: 'Complete Power Plant breaker-command Exec task',
    category: 'ot_ics',
    tier: 'silver',
    rewardCredits: 600,
    target: 1,
    tableId: 'table5',
    otSiteId: 'power_plant',
  },
  {
    id: 'T0836',
    tCode: 'T0836',
    tactic: 'IMPAIR PROCESS CTRL',
    name: 'T0836 · MODIFY PARAMETER',
    description: 'Complete OT setpoint/threshold task (Plant/Bridge/Grain)',
    category: 'ot_ics',
    tier: 'bronze',
    rewardCredits: 400,
    target: 1,
    tableId: 'table5',
  },
  {
    id: 'T0831',
    tCode: 'T0831',
    tactic: 'IMPACT (ICS)',
    name: 'T0831 · MANIPULATE CTRL',
    description: 'Complete Bridge Control hydraulic loop Exec task',
    category: 'ot_ics',
    tier: 'gold',
    rewardCredits: 900,
    target: 1,
    tableId: 'table5',
    otSiteId: 'bridge_control',
  },
  {
    id: 'T0816',
    tCode: 'T0816',
    tactic: 'INHIBIT RESPONSE',
    name: 'T0816 · DEVICE RESTART',
    description: 'Complete Airport Baggage PLC reboot-loop Exec task',
    category: 'ot_ics',
    tier: 'silver',
    rewardCredits: 600,
    target: 1,
    tableId: 'table5',
    otSiteId: 'airport_baggage',
  },
  {
    id: 'T0879',
    tCode: 'T0879',
    tactic: 'IMPACT (ICS)',
    name: 'T0879 · DAMAGE PROPERTY',
    description: 'Complete Grain Production silo safety-limit Exec task',
    category: 'ot_ics',
    tier: 'gold',
    rewardCredits: 900,
    target: 1,
    tableId: 'table5',
    otSiteId: 'grain_production',
  },
  {
    id: 'T0826',
    tCode: 'T0826',
    tactic: 'IMPACT (ICS)',
    name: 'T0826 · LOSS OF AVAIL',
    description: 'Complete Airport or Cargo Terminal availability task',
    category: 'ot_ics',
    tier: 'silver',
    rewardCredits: 600,
    target: 1,
    tableId: 'table5',
    otSiteId: 'cargo_terminal',
  },
  {
    id: 'T0882',
    tCode: 'T0882',
    tactic: 'COLLECTION (ICS)',
    name: 'T0882 · THEFT OF OPS INFO',
    description: 'Complete Cargo Terminal manifest exfil Exec task',
    category: 'ot_ics',
    tier: 'gold',
    rewardCredits: 900,
    target: 1,
    tableId: 'table5',
    otSiteId: 'cargo_terminal',
  },
];

export function getAchievementSpec(id: AchievementId): AchievementSpec | undefined {
  return ACHIEVEMENT_CATALOG.find((a) => a.id === id);
}
