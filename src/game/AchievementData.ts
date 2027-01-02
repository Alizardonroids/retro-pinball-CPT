import type { ActiveCptTableId, MitreTCodeId, OtIcsSiteId } from '../config/cptConfig';

export type AchievementCategory =
  | 'apts'
  | 'threat_hunting'
  | 'pentesting'
  | 'incident_response'
  | 'mock_mission'
  | 'ot_ics';

export type AchievementTier = 'bronze' | 'silver' | 'gold';

export type AchievementId =
  // APTs (8)
  | 'apt28'
  | 'apt29'
  | 'lazarus_group'
  | 'volt_typhoon'
  | 'sandworm'
  | 'fin7'
  | 'scattered_spider'
  | 'salt_typhoon'
  // Threat Hunting (6)
  | 'beacon_c2'
  | 'lolbins_ps'
  | 'rootkits_bootkits'
  | 'plugx_rat'
  | 'china_chopper'
  | 'dll_sideloaders'
  // Pentesting (6)
  | 'mimikatz'
  | 'cobalt_strike'
  | 'bloodhound'
  | 'impacket'
  | 'sliver_c2'
  | 'responder'
  // Incident Response (6)
  | 'lockbit_blackcat'
  | 'conti'
  | 'redline_stealer'
  | 'lumma_stealer'
  | 'emotet'
  | 'qakbot'
  // Mock Mission / Cyber Range (6)
  | 'mitre_caldera'
  | 'atomic_red_team'
  | 'mythic_c2'
  | 'red_cell_overlord'
  | 'purple_harness'
  | 'live_fire_ready'
  // OT / ICS (6)
  | 'stuxnet'
  | 'triton_trisis'
  | 'industroyer'
  | 'pipedream'
  | 'blackenergy3'
  | 'frostygoop';

export interface AchievementSpec {
  readonly id: AchievementId;
  readonly badge: string;
  readonly classification: string;
  readonly name: string;
  readonly description: string;
  readonly category: AchievementCategory;
  readonly tier: AchievementTier;
  readonly rewardCredits: number;
  readonly target: number;
  readonly tableId?: ActiveCptTableId;
  readonly otSiteId?: OtIcsSiteId;
  readonly linkedMitreCodes?: readonly MitreTCodeId[];
}

export const ACHIEVEMENT_CATEGORIES: readonly { id: AchievementCategory; label: string }[] = [
  { id: 'apts', label: 'APTs' },
  { id: 'threat_hunting', label: 'HUNT' },
  { id: 'pentesting', label: 'PENTEST' },
  { id: 'incident_response', label: 'IR' },
  { id: 'mock_mission', label: 'MOCK' },
  { id: 'ot_ics', label: 'OT/ICS' },
];

/**
 * 38-entry Threat Actors, Malware & Adversary-Emulation Codex replacing MITRE
 * T-codes outside of the Mission Log TTP view.
 */
export const ACHIEVEMENT_CATALOG: readonly AchievementSpec[] = [
  // APTs (8)
  {
    id: 'apt28',
    badge: 'APT28',
    classification: 'STATE ESPIONAGE',
    name: 'APT28 (Fancy Bear)',
    description: 'Spear-phishing, credential harvesting & router targeting. Reach 4x combo on Hunt or Pentest.',
    category: 'apts',
    tier: 'silver',
    rewardCredits: 250,
    target: 1,
    linkedMitreCodes: ['T1595'],
  },
  {
    id: 'apt29',
    badge: 'APT29',
    classification: 'STEALTH INTELLIGENCE',
    name: 'APT29 (Cozy Bear)',
    description: 'Supply-chain compromises, cloud token abuse & low-noise persistence. Defeat Threat Hunt Boss.',
    category: 'apts',
    tier: 'gold',
    rewardCredits: 450,
    target: 1,
    tableId: 'table1',
  },
  {
    id: 'lazarus_group',
    badge: 'LAZRS',
    classification: 'DESTRUCTIVE / FINANCIAL',
    name: 'Lazarus Group',
    description: 'Banking intrusions, supply-chain trojans & wiper operations. Defeat IR Boss.',
    category: 'apts',
    tier: 'gold',
    rewardCredits: 450,
    target: 1,
    tableId: 'table3',
  },
  {
    id: 'volt_typhoon',
    badge: 'VOLT',
    classification: 'CRITICAL INFRA LOTL',
    name: 'Volt Typhoon',
    description: 'Living-off-the-land long-term access across IT/OT boundaries. Reach Norming Sync on Hunt or OT.',
    category: 'apts',
    tier: 'gold',
    rewardCredits: 450,
    target: 1,
  },
  {
    id: 'sandworm',
    badge: 'APT44',
    classification: 'ICS / GRID SABOTAGE',
    name: 'Sandworm (APT44)',
    description: 'Disruptive grid attacks, ICS/OT sabotage & destructive wipers. Defeat OT/ICS Boss.',
    category: 'apts',
    tier: 'gold',
    rewardCredits: 500,
    target: 1,
    tableId: 'table5',
  },
  {
    id: 'fin7',
    badge: 'FIN7',
    classification: 'FINANCIAL INTRUSION',
    name: 'FIN7',
    description: 'Phishing lures, payment/POS targeting & custom backdoors. Defeat Pentesting Boss.',
    category: 'apts',
    tier: 'gold',
    rewardCredits: 450,
    target: 1,
    tableId: 'table2',
  },
  {
    id: 'scattered_spider',
    badge: 'SPIDR',
    classification: 'IDENTITY & CLOUD',
    name: 'Scattered Spider',
    description: 'Social engineering, MFA fatigue & hypervisor ransomware ops. Score 25,000+ on Pentest or IR.',
    category: 'apts',
    tier: 'silver',
    rewardCredits: 300,
    target: 1,
  },
  {
    id: 'salt_typhoon',
    badge: 'SALT',
    classification: 'TELECOM ESPIONAGE',
    name: 'Salt Typhoon',
    description: 'Edge-router interception & lawful-intercept network persistence. Reach Performing Sync on any mission.',
    category: 'apts',
    tier: 'gold',
    rewardCredits: 450,
    target: 1,
  },

  // Threat Hunting (6)
  {
    id: 'beacon_c2',
    badge: 'BEACN',
    classification: 'C2 TELEMETRY',
    name: 'Beacon / C2 Implants',
    description: 'Call-home loaders hunted via DNS, HTTPS & SMB beaconing patterns. Complete Threat Hunt T1071 Exec.',
    category: 'threat_hunting',
    tier: 'bronze',
    rewardCredits: 150,
    target: 1,
    tableId: 'table1',
    linkedMitreCodes: ['T1071'],
  },
  {
    id: 'lolbins_ps',
    badge: 'LOLBN',
    classification: 'EXECUTION / EVASION',
    name: 'LOLBins (PowerShell / WMI)',
    description: 'Native OS binaries & scripts abused for defense evasion. Hit 5x combo or complete T1053 on Hunt.',
    category: 'threat_hunting',
    tier: 'bronze',
    rewardCredits: 150,
    target: 1,
    tableId: 'table1',
    linkedMitreCodes: ['T1053'],
  },
  {
    id: 'rootkits_bootkits',
    badge: 'ROOTK',
    classification: 'KERNEL PERSISTENCE',
    name: 'Rootkits / Bootkits',
    description: 'Kernel- or firmware-level persistence checked in memory sweeps. Complete Threat Hunt T1055 task.',
    category: 'threat_hunting',
    tier: 'silver',
    rewardCredits: 250,
    target: 1,
    tableId: 'table1',
    linkedMitreCodes: ['T1055'],
  },
  {
    id: 'plugx_rat',
    badge: 'PLUGX',
    classification: 'MODULAR BACKDOOR',
    name: 'PlugX RAT',
    description: 'DLL-sideloaded remote access trojan across espionage hunts. Reach Norming Sync or Boss on Hunt.',
    category: 'threat_hunting',
    tier: 'silver',
    rewardCredits: 250,
    target: 1,
    tableId: 'table1',
    linkedMitreCodes: ['T1021'],
  },
  {
    id: 'china_chopper',
    badge: 'CHOPR',
    classification: 'WEB SHELL',
    name: 'China Chopper',
    description: 'Compact server-side web shell used for covert lateral access. Score 15,000+ or capture 1 on Hunt.',
    category: 'threat_hunting',
    tier: 'bronze',
    rewardCredits: 175,
    target: 1,
    tableId: 'table1',
  },
  {
    id: 'dll_sideloaders',
    badge: 'SIDEL',
    classification: 'DEFENSE EVASION',
    name: 'DLL Sideloaders',
    description: 'Signed-binary search-order hijacking for covert C2 exfiltration. Document Hunt T1041 findings.',
    category: 'threat_hunting',
    tier: 'gold',
    rewardCredits: 425,
    target: 1,
    tableId: 'table1',
    linkedMitreCodes: ['T1041'],
  },

  // Pentesting (6)
  {
    id: 'mimikatz',
    badge: 'MIMIK',
    classification: 'CREDENTIAL ACCESS',
    name: 'Mimikatz',
    description: 'LSASS credential-dumping utility emulated during identity audits. Document Pentest T1003 findings.',
    category: 'pentesting',
    tier: 'gold',
    rewardCredits: 425,
    target: 1,
    tableId: 'table2',
    linkedMitreCodes: ['T1003'],
  },
  {
    id: 'cobalt_strike',
    badge: 'CSTRK',
    classification: 'ADVERSARY EMULATION',
    name: 'Cobalt Strike',
    description: 'Commercial beacon framework emulated in red-team/CPT exercises. Complete Pentest T1190 task.',
    category: 'pentesting',
    tier: 'silver',
    rewardCredits: 250,
    target: 1,
    tableId: 'table2',
    linkedMitreCodes: ['T1190'],
  },
  {
    id: 'bloodhound',
    badge: 'BLDHD',
    classification: 'AD ATTACK PATHS',
    name: 'BloodHound',
    description: 'Active Directory graph mapping for privilege-escalation paths. Complete Pentest T1595 scan.',
    category: 'pentesting',
    tier: 'bronze',
    rewardCredits: 150,
    target: 1,
    tableId: 'table2',
    linkedMitreCodes: ['T1595'],
  },
  {
    id: 'impacket',
    badge: 'IMPKT',
    classification: 'LATERAL TOOLKIT',
    name: 'Impacket',
    description: 'Python SMB/Kerberos toolkit for remote execution testing. Score 20,000+ or defeat Pentest Boss.',
    category: 'pentesting',
    tier: 'silver',
    rewardCredits: 250,
    target: 1,
    tableId: 'table2',
    linkedMitreCodes: ['T1059'],
  },
  {
    id: 'sliver_c2',
    badge: 'SLIVR',
    classification: 'OPEN-SOURCE C2',
    name: 'Sliver C2',
    description: 'Cross-platform Go implant framework used in covert red-team ops. Reach Performing Sync on Pentest.',
    category: 'pentesting',
    tier: 'gold',
    rewardCredits: 400,
    target: 1,
    tableId: 'table2',
    linkedMitreCodes: ['T1078'],
  },
  {
    id: 'responder',
    badge: 'RSPND',
    classification: 'LLMNR POISONER',
    name: 'Responder',
    description: 'Internal hash-capture tool targeting LLMNR/NBT-NS traffic. Hit 5x combo or capture 1 on Pentest.',
    category: 'pentesting',
    tier: 'bronze',
    rewardCredits: 175,
    target: 1,
    tableId: 'table2',
  },

  // Incident Response (6)
  {
    id: 'lockbit_blackcat',
    badge: 'LCKBT',
    classification: 'RANSOMWARE',
    name: 'LockBit / BlackCat (ALPHV)',
    description: 'Double-extortion ransomware with shadow-copy deletion. Complete IR T1486 ransomware Exec.',
    category: 'incident_response',
    tier: 'bronze',
    rewardCredits: 175,
    target: 1,
    tableId: 'table3',
    linkedMitreCodes: ['T1486'],
  },
  {
    id: 'conti',
    badge: 'CONTI',
    classification: 'ENTERPRISE LOCKER',
    name: 'Conti',
    description: 'Fast multi-threaded ransomware & defense-impairing playbook. Complete IR T1562 containment task.',
    category: 'incident_response',
    tier: 'silver',
    rewardCredits: 250,
    target: 1,
    tableId: 'table3',
    linkedMitreCodes: ['T1562'],
  },
  {
    id: 'redline_stealer',
    badge: 'REDLN',
    classification: 'INFOSTEALER',
    name: 'RedLine Stealer',
    description: 'Harvests browser sessions, saved credentials & crypto wallets. Clear a capture or Boss on IR.',
    category: 'incident_response',
    tier: 'silver',
    rewardCredits: 250,
    target: 1,
    tableId: 'table3',
    linkedMitreCodes: ['T1490'],
  },
  {
    id: 'lumma_stealer',
    badge: 'LUMMA',
    classification: 'MAAS INFOSTEALER',
    name: 'Lumma Stealer',
    description: 'Token & credential exfiltrator delivered via fake updates. Score 25,000+ or Performing Sync on IR.',
    category: 'incident_response',
    tier: 'gold',
    rewardCredits: 425,
    target: 1,
    tableId: 'table3',
    linkedMitreCodes: ['T1567'],
  },
  {
    id: 'emotet',
    badge: 'EMOTT',
    classification: 'MODULAR LOADER',
    name: 'Emotet',
    description: 'Initial-access broker loader preceding ransomware deployment. Document IR T1070 timeline.',
    category: 'incident_response',
    tier: 'gold',
    rewardCredits: 425,
    target: 1,
    tableId: 'table3',
    linkedMitreCodes: ['T1070'],
  },
  {
    id: 'qakbot',
    badge: 'QAKBT',
    classification: 'ACCESS LOADER',
    name: 'Qakbot',
    description: 'Thread-hijacking loader delivering follow-on C2 beacons. Reach Norming Sync or 5x combo on IR.',
    category: 'incident_response',
    tier: 'bronze',
    rewardCredits: 175,
    target: 1,
    tableId: 'table3',
  },

  // Mock Mission / Cyber Range (6)
  {
    id: 'mitre_caldera',
    badge: 'CLDRA',
    classification: 'EMULATION ENGINE',
    name: 'MITRE CALDERA',
    description: 'Automated ATT&CK adversary emulation running modular Sandcat agents. Complete Mock Hunt T1087 or T1018.',
    category: 'mock_mission',
    tier: 'bronze',
    rewardCredits: 175,
    target: 1,
    tableId: 'table4',
    linkedMitreCodes: ['T1087', 'T1018'],
  },
  {
    id: 'atomic_red_team',
    badge: 'ATMIC',
    classification: 'TTP TEST LIBRARY',
    name: 'Atomic Red Team',
    description: 'Repeatable YAML micro-tests validating detection rules per technique. Complete Mock Pentest T1110 or T1558.',
    category: 'mock_mission',
    tier: 'silver',
    rewardCredits: 250,
    target: 1,
    tableId: 'table4',
    linkedMitreCodes: ['T1110', 'T1558'],
  },
  {
    id: 'mythic_c2',
    badge: 'MYTHC',
    classification: 'PURPLE-TEAM C2',
    name: 'Mythic C2 Framework',
    description: 'Collaborative multi-agent C2 with full operator audit trails. Complete Mock IR T1547 or T1027 drill.',
    category: 'mock_mission',
    tier: 'silver',
    rewardCredits: 275,
    target: 1,
    tableId: 'table4',
    linkedMitreCodes: ['T1547', 'T1027'],
  },
  {
    id: 'red_cell_overlord',
    badge: 'OPFOR',
    classification: 'RANGE APEX BOSS',
    name: 'OpFor Red Cell Overlord',
    description: 'Multi-domain cyber-range hydra boss enforcing strict white-cell ROE. Defeat Boss Arena on Mock Mission.',
    category: 'mock_mission',
    tier: 'gold',
    rewardCredits: 500,
    target: 1,
    tableId: 'table4',
  },
  {
    id: 'purple_harness',
    badge: 'PURPL',
    classification: 'DETECTION VALIDATION',
    name: 'Purple Harness',
    description: 'Closed-loop emulation-to-SIEM validation suite. Score 25,000+ or reach Performing Sync on Mock Mission.',
    category: 'mock_mission',
    tier: 'gold',
    rewardCredits: 400,
    target: 1,
    tableId: 'table4',
  },
  {
    id: 'live_fire_ready',
    badge: 'LIVEF',
    classification: 'DIGITAL-TWIN DRILL',
    name: 'Live-Fire Range Certified',
    description: 'Cross-domain OT/ICS twin rehearsal with zero disruption. Complete Mock OT T0846 or T0801.',
    category: 'mock_mission',
    tier: 'gold',
    rewardCredits: 425,
    target: 1,
    tableId: 'table4',
    linkedMitreCodes: ['T0846', 'T0801'],
  },

  // OT / ICS (6)
  {
    id: 'stuxnet',
    badge: 'STUX',
    classification: 'ICS / PLC WORM',
    name: 'Stuxnet',
    description: 'Landmark ICS worm manipulating PLC logic while spoofing telemetry. Complete Power Plant T0855.',
    category: 'ot_ics',
    tier: 'gold',
    rewardCredits: 450,
    target: 1,
    tableId: 'table5',
    otSiteId: 'power_plant',
    linkedMitreCodes: ['T0855'],
  },
  {
    id: 'triton_trisis',
    badge: 'TRITN',
    classification: 'SIS SAFETY MALWARE',
    name: 'Triton / Trisis',
    description: 'Safety-instrumented system malware targeting industrial controllers. Complete T0836 or Grain T0879.',
    category: 'ot_ics',
    tier: 'gold',
    rewardCredits: 450,
    target: 1,
    tableId: 'table5',
    otSiteId: 'grain_production',
    linkedMitreCodes: ['T0836', 'T0879'],
  },
  {
    id: 'industroyer',
    badge: 'INDST',
    classification: 'GRID PROTOCOL MALWARE',
    name: 'Industroyer / Industroyer2',
    description: 'Grid malware speaking substation protocols directly. Complete Bridge Control T0831 task.',
    category: 'ot_ics',
    tier: 'gold',
    rewardCredits: 450,
    target: 1,
    tableId: 'table5',
    otSiteId: 'bridge_control',
    linkedMitreCodes: ['T0831'],
  },
  {
    id: 'pipedream',
    badge: 'PIPED',
    classification: 'MODULAR ICS SUITE',
    name: 'Pipedream (Incontroller)',
    description: 'Modular framework aimed at PLCs, OPC UA & industrial servers. Complete Airport Baggage T0816.',
    category: 'ot_ics',
    tier: 'silver',
    rewardCredits: 325,
    target: 1,
    tableId: 'table5',
    otSiteId: 'airport_baggage',
    linkedMitreCodes: ['T0816'],
  },
  {
    id: 'blackenergy3',
    badge: 'BLKE3',
    classification: 'GRID DISRUPTION',
    name: 'BlackEnergy 3',
    description: 'HMI hijacking & wiper suite causing utility outages. Complete Airport or Cargo T0826 task.',
    category: 'ot_ics',
    tier: 'silver',
    rewardCredits: 325,
    target: 1,
    tableId: 'table5',
    otSiteId: 'cargo_terminal',
    linkedMitreCodes: ['T0826'],
  },
  {
    id: 'frostygoop',
    badge: 'FROST',
    classification: 'MODBUS ICS MALWARE',
    name: 'FrostyGoop',
    description: 'Crafts Modbus TCP commands disrupting municipal OT systems. Complete Cargo Terminal T0882 task.',
    category: 'ot_ics',
    tier: 'gold',
    rewardCredits: 450,
    target: 1,
    tableId: 'table5',
    otSiteId: 'cargo_terminal',
    linkedMitreCodes: ['T0882'],
  },
];

export function getAchievementSpec(id: AchievementId): AchievementSpec | undefined {
  return ACHIEVEMENT_CATALOG.find((a) => a.id === id);
}
