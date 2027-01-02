export type TableSlotId = 'table1' | 'table2' | 'table3' | 'table4' | 'table5';

export interface TableSpec {
  readonly id: TableSlotId;
  readonly title: string;
  readonly missionCode: string;
  readonly zoneName: string;
  readonly emblemName: string;
  readonly status: 'playable' | 'coming_soon';
  readonly roeEnforced: boolean;
  readonly supportsIcsSelector?: boolean;
  readonly supportsScenarioSelector?: boolean;
  readonly accentColor: string;
  readonly accentGlow: string;
  readonly bgTop: string;
  readonly bgBottom: string;
  readonly tagline: string;
  readonly highlights: readonly string[];
}

export const TABLE_CATALOG: readonly TableSpec[] = [
  {
    id: 'table1',
    title: 'THREAT HUNTING',
    missionCode: 'MSN 01',
    zoneName: 'MISSION 01 // PROACTIVE HUNT',
    emblemName: 'ROE: FREE',
    status: 'playable',
    roeEnforced: false,
    accentColor: '#3EC4D4',
    accentGlow: 'rgba(62, 196, 212, 0.38)',
    bgTop: '#0A2540',
    bgBottom: '#071424',
    tagline: 'Proactive beacon hunting, process injection sweeps & SIEM telemetry.',
    highlights: ['ROE FREE', 'SENSORS', 'SIEM'],
  },
  {
    id: 'table2',
    title: 'PENTESTING',
    missionCode: 'MSN 02',
    zoneName: 'MISSION 02 // OFFENSIVE OPS',
    emblemName: 'ROE: ENFORCED',
    status: 'playable',
    roeEnforced: true,
    accentColor: '#F2643B',
    accentGlow: 'rgba(242, 100, 59, 0.36)',
    bgTop: '#3D120C',
    bgBottom: '#1C0806',
    tagline: 'Authorized recon, exploit validation & strict Rules of Engagement.',
    highlights: ['ROE LOCK', 'KALI / NMAP', 'MSF / C2'],
  },
  {
    id: 'table3',
    title: 'INCIDENT RESPONSE',
    missionCode: 'MSN 03',
    zoneName: 'MISSION 03 // CONTAINMENT',
    emblemName: 'ROE: FREE',
    status: 'playable',
    roeEnforced: false,
    accentColor: '#F2C94C',
    accentGlow: 'rgba(242, 201, 76, 0.36)',
    bgTop: '#162440',
    bgBottom: '#0B101D',
    tagline: 'Rapid containment, disk imaging, forensic nodes & recovery triage.',
    highlights: ['ROE FREE', 'IMAGING', 'FORENSICS'],
  },
  {
    id: 'table4',
    title: 'MOCK MISSION',
    missionCode: 'MSN 04',
    zoneName: 'MISSION 04 // CYBER RANGE',
    emblemName: 'ROE: ENFORCED',
    status: 'playable',
    roeEnforced: true,
    supportsScenarioSelector: true,
    accentColor: '#48C26A',
    accentGlow: 'rgba(72, 194, 106, 0.38)',
    bgTop: '#0E331D',
    bgBottom: '#071A0F',
    tagline: '4-flipper tactical cyber range across 4 cross-domain rehearsal decks.',
    highlights: ['ROE LOCK', '4 SIM MODES', 'ALL 12 PERKS'],
  },
  {
    id: 'table5',
    title: 'OT / ICS',
    missionCode: 'MSN 05',
    zoneName: 'MISSION 05 // SCADA / ICS',
    emblemName: 'ROE: ENFORCED',
    status: 'playable',
    roeEnforced: true,
    supportsIcsSelector: true,
    accentColor: '#98AABF',
    accentGlow: 'rgba(152, 170, 191, 0.38)',
    bgTop: '#2C343E',
    bgBottom: '#151A20',
    tagline: 'Industrial control defense across 5 selectable critical sites.',
    highlights: ['ROE LOCK', '5 ICS SITES', 'ALL 12 PERKS'],
  },
] as const;
