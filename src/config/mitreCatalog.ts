import type { ActiveCptTableId, MitreTCodeId, OtIcsSiteId } from './cptConfig';

export interface MitreTtpSpec {
  readonly code: MitreTCodeId;
  readonly tactic: string;
  readonly name: string;
  readonly description: string;
  readonly tableId: ActiveCptTableId;
  readonly otSiteId?: OtIcsSiteId;
}

/**
 * MITRE ATT&CK & ICS T-code catalog preserved exclusively for the Mission Log
 * TTP tab and live Execution queue steps.
 */
export const MITRE_TTP_CATALOG: readonly MitreTtpSpec[] = [
  // Threat Hunting (table1) — 5 T-codes
  {
    code: 'T1071',
    tactic: 'COMMAND & CONTROL',
    name: 'T1071 · APP LAYER PROTO',
    description: 'Complete Threat Hunting Exec TTP list (C2 beacon hunt)',
    tableId: 'table1',
  },
  {
    code: 'T1053',
    tactic: 'PERSISTENCE',
    name: 'T1053 · SCHEDULED TASK',
    description: 'Clear a Threat Hunting Capture/Boss encounter or 5x combo',
    tableId: 'table1',
  },
  {
    code: 'T1055',
    tactic: 'DEFENSE EVASION',
    name: 'T1055 · PROCESS INJECTION',
    description: 'Complete Threat Hunting Execution task sweep',
    tableId: 'table1',
  },
  {
    code: 'T1021',
    tactic: 'LATERAL MOVEMENT',
    name: 'T1021 · REMOTE SERVICES',
    description: 'Reach Norming Crew Sync or defeat Threat Hunting Boss',
    tableId: 'table1',
  },
  {
    code: 'T1041',
    tactic: 'EXFILTRATION',
    name: 'T1041 · EXFIL OVER C2',
    description: 'Document Threat Hunting MITRE findings in Execution',
    tableId: 'table1',
  },

  // Pentesting (table2) — 5 T-codes
  {
    code: 'T1595',
    tactic: 'RECONNAISSANCE',
    name: 'T1595 · ACTIVE SCANNING',
    description: 'Complete Pentesting Exec TTP list (recon scan)',
    tableId: 'table2',
  },
  {
    code: 'T1190',
    tactic: 'INITIAL ACCESS',
    name: 'T1190 · EXPLOIT PUBLIC APP',
    description: 'Complete Pentesting edge-surface validation task',
    tableId: 'table2',
  },
  {
    code: 'T1059',
    tactic: 'EXECUTION',
    name: 'T1059 · CMD & SCRIPTING',
    description: 'Defeat Pentesting Boss or score 25,000+ on Pentesting',
    tableId: 'table2',
  },
  {
    code: 'T1003',
    tactic: 'CREDENTIAL ACCESS',
    name: 'T1003 · CREDENTIAL DUMP',
    description: 'Document Pentesting credential findings in Execution',
    tableId: 'table2',
  },
  {
    code: 'T1078',
    tactic: 'DEFENSE EVASION',
    name: 'T1078 · VALID ACCOUNTS',
    description: 'Reach Performing Crew Sync on Pentesting',
    tableId: 'table2',
  },

  // Incident Response (table3) — 5 T-codes
  {
    code: 'T1486',
    tactic: 'IMPACT',
    name: 'T1486 · DATA ENCRYPTED',
    description: 'Complete IR Exec TTP list (ransomware triage)',
    tableId: 'table3',
  },
  {
    code: 'T1562',
    tactic: 'DEFENSE EVASION',
    name: 'T1562 · IMPAIR DEFENSES',
    description: 'Complete IR impaired-defenses containment task',
    tableId: 'table3',
  },
  {
    code: 'T1490',
    tactic: 'IMPACT',
    name: 'T1490 · INHIBIT RECOVERY',
    description: 'Defeat IR Boss or clear a Capture encounter on IR',
    tableId: 'table3',
  },
  {
    code: 'T1070',
    tactic: 'DEFENSE EVASION',
    name: 'T1070 · INDICATOR REMOVAL',
    description: 'Document IR timeline & MITRE findings in Execution',
    tableId: 'table3',
  },
  {
    code: 'T1567',
    tactic: 'EXFILTRATION',
    name: 'T1567 · EXFIL OVER WEB',
    description: 'Score 25,000+ or reach Performing Sync on IR',
    tableId: 'table3',
  },

  // OT / ICS (table5) — 7 ICS T-codes across all 5 facilities
  {
    code: 'T0855',
    tactic: 'IMPAIR PROCESS CTRL',
    name: 'T0855 · UNAUTH CMD MSG',
    description: 'Complete Power Plant breaker-command Exec task',
    tableId: 'table5',
    otSiteId: 'power_plant',
  },
  {
    code: 'T0836',
    tactic: 'IMPAIR PROCESS CTRL',
    name: 'T0836 · MODIFY PARAMETER',
    description: 'Complete OT setpoint/threshold task (Plant/Bridge/Grain)',
    tableId: 'table5',
  },
  {
    code: 'T0831',
    tactic: 'IMPACT (ICS)',
    name: 'T0831 · MANIPULATE CTRL',
    description: 'Complete Bridge Control hydraulic loop Exec task',
    tableId: 'table5',
    otSiteId: 'bridge_control',
  },
  {
    code: 'T0816',
    tactic: 'INHIBIT RESPONSE',
    name: 'T0816 · DEVICE RESTART',
    description: 'Complete Airport Baggage PLC reboot-loop Exec task',
    tableId: 'table5',
    otSiteId: 'airport_baggage',
  },
  {
    code: 'T0879',
    tactic: 'IMPACT (ICS)',
    name: 'T0879 · DAMAGE PROPERTY',
    description: 'Complete Grain Production silo safety-limit Exec task',
    tableId: 'table5',
    otSiteId: 'grain_production',
  },
  {
    code: 'T0826',
    tactic: 'IMPACT (ICS)',
    name: 'T0826 · LOSS OF AVAIL',
    description: 'Complete Airport or Cargo Terminal availability task',
    tableId: 'table5',
    otSiteId: 'cargo_terminal',
  },
  {
    code: 'T0882',
    tactic: 'COLLECTION (ICS)',
    name: 'T0882 · THEFT OF OPS INFO',
    description: 'Complete Cargo Terminal manifest exfil Exec task',
    tableId: 'table5',
    otSiteId: 'cargo_terminal',
  },
];
