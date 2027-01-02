// AUTO-GENERATED from CHANGELOG.md by scripts/sync-changelog.mjs — DO NOT EDIT MANUALLY.
// Run `npm run sync-changelog` (also runs automatically on dev/build).

import type { ReleaseNoteEntry } from './releaseNotes';

export const GENERATED_CHANGELOG_NOTES: readonly ReleaseNoteEntry[] = [
  {
    "version": "2.0.4",
    "date": "2027-01-02",
    "headline": "Expanded Full-Viewport Intel Question & Drill Modals: Removed the…",
    "badge": "NEW",
    "highlights": [
      "Expanded Full-Viewport Intel Question & Drill Modals: Removed the narrow 344px card cap on IntelCheckModal (Armory Intel Bounty, Phase Clearance/Post-Mission Checks, Boss Pre-Breach) and IntelDrillModal (Lobby, Question, Reveal, and Debrief), expanding to a safe-area-aware responsive card (min(95vw, 680px), up to 92dvh), upgrading prose (prompts, answer choices, Intel Briefs, stakes) to high-legibility clamp() sans-serif with 48px+ touch targets while keeping scaled-up retro monospace for headers, timers, keycaps, and CLI/log snippets, adding smooth post-reveal scroll-into-view, and enlarging the Armory ⚡ INTEL BOUNTY button."
    ]
  },
  {
    "version": "2.0.3",
    "date": "2027-01-02",
    "headline": "PLC Core Physical Ball-Lock Socket: Converted PLC CORE on Table 5…",
    "badge": "TABLE5",
    "highlights": [
      "PLC Core Physical Ball-Lock Socket: Converted PLC CORE on Table 5 (OT / ICS) into a real physical ball-lock socket that visibly clamps Ball 1 inside 4 steel jaws with cyan containment arcs and spawns Ball 2 in the plunger lane (without incrementing ballNumber or re-opening the facility selector). Hit PLC CORE a 2nd time—or complete Upper ML/CL/NA/HA Rollovers, the DIN Breaker Bank, or HMI Bus-Lock 3/3—to release into 2-Ball Bus Multiball; includes drain failsafes (4s failsafe saver if Ball Saver is off, lock preserved if Ball Saver is active).",
      "Servo Magnet Arm / Substation Crane & Anti-Stuck Cove Bumper: Clearing all 3 right-side DIN breakers now keeps the bay open and deploys an articulated telescoping Servo Magnet Crane (16s ready window) that grabs, supercharges (+50% rotor charge, +1X multiplier, +2,500 PTS, +75P), and slingshots the ball toward PLC CORE / Uplink Ramp before retracting and resetting breakers. Replaced the top-of-cove resting pocket with an active SCADA Arc Micro-Bumper (cove-roof-bumper) and sloped hazard bridge wall sealing the gap to the plunger divider.",
      "50/50 OT-Bus Conduit Routing & #2 OT Busway Crown Drop: Alternating OT-Bus Conduit exits now launch upward toward the ML/CL/NA/HA crown rollovers 50% of the time and downward into the bumpers 50% of the time, with an illuminated UP/DN route indicator bezel at the exit hatch. Shortened #2 OT Busway (skywayPoints) to drop balls from an overhead nozzle collar at (224, 38) straight across the ML/CL/NA/HA upper rollovers (mezzanineExitPoints left untouched).",
      "Harder Sandworm (APT44) Boss Arena (Table 5 Only): Raised Sandworm base HP 14 → 22 (stage-scaled 22/30/38/44 while keeping Tables 1–4 untouched), required 3 hits per Relay Pillar (1800ms stun, 2-ball arena multiball cap, 3-pip pillar visuals), added an Armored Burrow / Sub-Floor Ambush phase (invulnerable while diving/tunneling with glowing subterranean trench trail, warning reticle, and shockwave eruption), strengthened Magnetic Surge with Phase 2 Dual-Polarity Overload mid-surge polarity flips, tightened hover/glide cadence, and narrowed Table 5's post-slam 2X CRIT window (3000ms → 1800ms).",
      "Center Roulette Multiball Z-Order: Fixed the Layer 2 draw order in Table5Renderer.ts so live second balls roll visibly above the spinning Center Roulette wheel, and excluded captured/locked/crane-held balls from duplicate deck rendering."
    ]
  },
  {
    "version": "2.0.2",
    "date": "2027-01-02",
    "headline": "Table 4 Clean-Deck Full-Playfield Alignment — Regenerated Table 4's…",
    "badge": "TABLE4",
    "highlights": [
      "Table 4 Clean-Deck Full-Playfield Alignment — Regenerated Table 4's NORAD Tactical Holodeck playfield backdrop via a native 2-tile (3:4 top + 3:4 bottom) stitch at exact 720×1760 aspect ratio with zero vertical distortion, eliminating duplicate painted toy sockets and vertical drift across bumpers, slingshots, scoops, telemetry hub, S-Y-N-C arc, and plunger chute.",
      "1:1 Procedural Mounting Hardware — Added grounded gunmetal mounting collars, recessed lane/pad bezels, and crisp floor drop-shadows (zero shadowBlur) directly at live engine coordinates in Table4Renderer.ts so every bumper, scoop, slingshot, kickback, and hub bolts cleanly onto the clean holodeck deck."
    ]
  },
  {
    "version": "2.0.1",
    "date": "2027-01-02",
    "headline": "Nano Banana NORAD Tactical Holodeck Hybrid Overlay (Table 4)…",
    "badge": "TABLE4",
    "highlights": [
      "Nano Banana NORAD Tactical Holodeck Hybrid Overlay (Table 4): Upgraded table4-playfield-backdrop.png (720×1760 RGBA) and strictly alpha-masked table4-apron-foreground.png (720×1760 RGBA) with cohesive 16-bit SNES NORAD Tactical Holodeck artwork featuring olive-gunmetal riveted armor plating, phosphor-emerald holographic topo contours, polar radar rings, dark-fiber grating conduits, and dual green-CRT oscilloscope / polar-radar range-control apron consoles with amber hazard rim trim.",
      "Complete Table 4 & HUD Cyber Range Visual Re-Skin: Switched Table4Renderer.ts to full-opacity hybrid overlay rendering with a NORAD olive-gunmetal fallback, added an active scenario nameplate (y = 587) and side rail accents (drawMockScenarioOverlay), stripped and re-skinned all remaining legacy botanical vector art (Red-Team/Blue-Team fiber-optic S-curve railways on gunmetal stilts, octagonal telemetry hub, radar reticle, Dark-Fiber Conduit ports, hex M-O-C-K crown pads, Range Armory bunker, OpFor Core scoop, Readiness Staging Rig, recessed Inject server bay, rotor vane spinner, armored slingshots/shield arcs/kickbacks preserving S-Y-N-C, SIM VORTEX roulette, tactical launch rail, and 8-node holo-core bracket ring; nudged OPFOR label clear of the mission beacon bracket), re-skinned the Table 4 NUDGE bar in HudRenderer.ts with a phosphor-emerald radar scanline sweep and amber crosshair icons, and banned 'PETAL VORTEX' in Table4OverlayAssets.test.ts."
    ]
  },
  {
    "version": "2.0.0",
    "date": "2027-01-01",
    "headline": "Table 4 — MOCK MISSION (MSN 04) Full Launch (All 5 Tables Live)…",
    "badge": "NEW",
    "highlights": [
      "Table 4 — MOCK MISSION (MSN 04) Full Launch (All 5 Tables Live): Unlocked Table 4 across the entire application (ALL 5 TABLES LIVE + MOCK pill) as a playable 16-bit SNES Tactical Cyber Range / Live-Fire Sim Deck preserving 100% of the 4-flipper Twin S-Curve Railways Matter.js geometry, S-Y-N-C bottom arc letters, ROE enforcement (ROE: ENFORCED), and all 12 Toolset Perks.",
      "On-Table Retro CRT Exercise Selector (4 Cross-Domain Rehearsal Decks): Added Table4ScenarioAssets.ts, Table4ScenarioSelectorRenderer.ts, and four 240×144 RGBA CRT preview cards (mock_hunt, mock_pentest, mock_ir, mock_ot) with tailored 16-step PREP (7) → EXEC (5) → POST_MISSION (4) mission queues, domain accent trims, flipper cycling, plunger lock-in, and persisted best grades.",
      "OPFOR RED CELL OVERLORD Boss Arena (boss4): Shipped a new 1344×756 4×2 RGBA sprite sheet (table4-opfor-boss-sheet.png, preserving legacy table4-boss-sheet.png for baseline integrity) with FIBER TETHER! grab and HOLO-LASER SWEEP! attacks inside the RED CELL CYBER RANGE arena (NODE SHATTER!).",
      "30-Entry Cyber-Range Compendium & Atlas (table4-compendium-atlas.png): Replaced all 30 placeholder specimens with authentic adversary-emulation / OpFor entries (CALDERA AGENT, OPFOR SKYWAY DRONE, RED CELL OVERLORD, RED-CELL SWARM, etc.) with lazy t4Link(...) upgrade chains and a packed 896×640 RGBA 16-bit atlas (Threat Intel total expanded 111 → 141).",
      "Knowledge Base, MITRE ATT&CK/ICS, Consumables & Achievements Expansion: Added 16 curated table4 Knowledge Base questions (80 → 96), 8 purple-team/emulation MITRE T-codes (22 → 30: T1087, T1018, T1110, T1558, T1547, T1027, T0846, T0801), 3 Range Armory Field Consumables (16 → 19: WHITE-CELL INJECT, RANGE SNAPSHOT, ROE OBSERVER PASS), and 6 Mock Mission achievements (32 → 38).",
      "Tactical Cyber Range Soundtrack & Boss Audio Tiers: Re-themed Table 4's 3 VHS Lo-Fi synthwave tracks to RANGE PROTOCOL, PHOSPHOR DRIFT, and RED CELL LIVE-FIRE while preserving track IDs, and extended CyberSfxVoices APT tier matching for OpFor / Red Cell Overlord / Red-Cell Swarm encounters.",
      "Hybrid Overlays & Cyber Range Emblem: Added 720×1760 RGBA table4-playfield-backdrop.png and alpha-masked table4-apron-foreground.png (Table4OverlayAssets.ts), replaced Table 4's locked padlock emblem with a holo-crosshair target emblem in Canvas and SVG, and added Table 4 overlays/selector modules to the acyclic 'table-4' Vite chunk."
    ]
  },
  {
    "version": "1.10.1",
    "date": "2027-01-01",
    "headline": "CPT Pinball Public App Name & Metadata: Updated the public app/icon…",
    "badge": "FEEL",
    "highlights": [
      "CPT Pinball Public App Name & Metadata: Updated the public app/icon name across manifest.webmanifest, index.html (apple-mobile-web-app-title, <title>, splash screen label), and 404.html to CPT Pinball with updated CPT Cyber Ops manifest copy.",
      "16-Bit Multi-Table App Icon Suite: Replaced the legacy placeholder icons and flat SVG favicon with new 16-bit SNES pixel art uniting all 4 active CPT tables (Threat Hunting radar, Pentesting lightning shield, Incident Response containment shield, and OT/ICS industrial gear) around a 4-energy chrome pinball and flippers across icon-512.png, icon-192.png, apple-touch-icon.png, safe-zone icon-maskable-512.png, and favicon-32.png (generated via scripts/build-app-icons.mjs)."
    ]
  },
  {
    "version": "1.10.0",
    "date": "2027-01-01",
    "headline": "On-Table Retro CRT ICS Facility Selector (Table 5): Moved OT/ICS…",
    "badge": "NEW",
    "highlights": [
      "On-Table Retro CRT ICS Facility Selector (Table 5): Moved OT/ICS facility selection from the Title Screen onto Table 5 before Ball 1 launch, featuring a riveted 16-bit SCADA CRT display with 5 crisp 16-bit SNES facility mini-previews (Power Plant, Bridge Control, Airport Baggage, Grain Production, Cargo Terminal), clean Left/Right Flipper cycling (plus on-screen ◀/▶ tap buttons), live 16-step tasking & MITRE T-code briefing strip, instant plunger lock-in with deployment banner, save/resume facility persistence, and a compact read-only facility summary badge on Mission Select.",
      "Full 16-Step Facility-Tailored OT/ICS Tasking: Expanded all 5 OT/ICS facilities in cptConfig.ts with unique 16-step (7 PREP, 5 EXEC, 4 POST_MISSION) mission profiles featuring site-specific objective names, distinct pinball shot routing (primaryTarget), and facility-tuned hit counts while preserving all MITRE T-codes and Pelican Case perk hooks."
    ]
  },
  {
    "version": "1.9.3",
    "date": "2027-01-01",
    "headline": "Spinner Task Decoupling (No Kickback Drain Required): Decoupled…",
    "badge": "MODES",
    "highlights": [
      "Spinner Task Decoupling (No Kickback Drain Required): Decoupled Travel Prep (prep_travel) and Exec MITRE List (exec_mitre_list) spinner_orbit progress from the 0–100% kickback charge bar in GameState.addSpinnerCharge(). Spinning the spinner twice now always completes both tasks even when kickbacks are already armed at 100% (including Easy Mode and WireGuard Keys) without needing to trigger an outlane kickback, and side kickers/slingshots/frenzy no longer accidentally advance spinner tasks.",
      "Direct Spinner Pass Detection Across Tables 1, 2, 3, and 5: Added 600ms-debounced GameState.reportSpinnerPass() and wired it directly into all 4 active table spinner handlers (Table1Engine, Table2Engine, Table3Engine, Table5Engine), also fixing Tables 3 and 5 where spinning the Disk/Bus Spinner previously never emitted spinner_orbit events."
    ]
  },
  {
    "version": "1.9.2",
    "date": "2027-01-01",
    "headline": "New Game Table Economy Reset: Selecting NEW GAME on Mission Select…",
    "badge": "NEW",
    "highlights": [
      "New Game Table Economy Reset: Selecting NEW GAME on Mission Select now opens a touch-friendly confirmation modal (START NEW GAME? → CANCEL / RESET & START) and wipes only the selected table's credits (0 CR), unlocked Pelican Case perks, equipped loadout, and extra equip slots (back to 4). NEW GAME appears whenever a table has a saved run or earned economy progress while preserving selectedMusicTrack, other tables, Mission Log grades, Threat Intel, Achievements, and Knowledge Mastery. Normal PLAY, RESUME, Pause RESTART MISSION, and Game Over REPLAY keep earned credits and gear.",
      "Post-Mission Task Consumable Lock: Marked all 10 +1 TASK consumables with advancesMissionTask: true (th_ioc_pack, th_yara_sweep, th_pcap_dump, pt_cli_macro, pt_exploit_payload, ir_disk_cloner, ir_host_isolation, ir_ram_dump, ot_network_tap, ot_golden_plc). Purchasing them is now locked throughout POST_MISSION and COMPLETE (with a clear warning banner and POST LOCK state in the Armory), and deploying a previously stowed pocket +1 TASK consumable during POST_MISSION applies only its secondary buff without advancing finale tasks or completing the mission.",
      "Post-Mission Label Update: Renamed the post_recommendations mission checklist label from RECOMMEND to RECOMMENDATIONS across all 4 active CPT tables.",
      "Pause Menu Options Submenu: Moved all 8 <TABLE> OPTIONS controls (CRT SCANLINES, SHAKE NUDGE, HAPTICS + TEST, DIFFICULTY, INTEL CHECKS, INTEL DRILL, SOUND & MUSIC, HOW TO PLAY) into a dedicated OPTIONS submenu reachable immediately from a pinned 2-column footer button pair (⚙ OPTIONS ▸ / ⚙ TOOLSET (X/Y)), with SOUND & MUSIC returning back to OPTIONS when opened from there."
    ]
  },
  {
    "version": "1.9.1",
    "date": "2027-01-01",
    "headline": "UI Touch & Pointer Registration Fix: Removed the unconditioned…",
    "badge": "NEW",
    "highlights": [
      "UI Touch & Pointer Registration Fix: Removed the unconditioned full-viewport position: fixed; inset: 0; z-index: 65; rule on #intel-check-root and #intel-drill-root that intercepted all touch and click events while closed, added explicit .hidden { display: none; pointer-events: none; } guards, scoped z-index: 68 and safe-area padding onto .intel-backdrop, enabled touch-action: pan-y scrolling on .intel-card, and added ModalCssIntegrity.test.ts regression coverage."
    ]
  },
  {
    "version": "1.9.0",
    "date": "2027-01-01",
    "headline": "Cybersecurity Knowledge Base (80 Questions): Added curated, offline…",
    "badge": "NEW",
    "highlights": [
      "Cybersecurity Knowledge Base (80 Questions): Added curated, offline TypeScript question bank (knowledgeCatalog.ts) spanning Threat Hunting (16), Pentesting (16), Incident Response (16), OT / ICS (16), and Core CPT & APTs (16), evenly balanced across MITRE TTP, APT / Malware, Tool & CLI, and Triage Log pillars and Analyst / Senior / Lead difficulty tiers with monospace CLI/log/SCADA snippets and 1-line Intel Briefs.",
      "In-Run Tactical Intel Checks (15s): Added IntelCheckModal with shuffled choices, [1]–[4] keyboard shortcuts, final-5s audio ticks, non-skippable timed check protection, and mandatory 1-line Intel Brief reveal across three natural pause beats: Mission Phase Transitions (PREP -> EXEC and EXEC -> POST_MISSION), optional Armory Intel Bounty (1/visit, +120 CR / floor-safe -40 CR), and Boss Pre-Breach Check (centralized edge trigger across all 4 active tables granting +2 Boss DMG, 6s exposed window, +8s timer, and +100 CR on pass or +2 HP / -5s on miss).",
      "Standalone Intel Drill & Spaced-Repetition Mastery: Added IntelDrillModal accessible from the Title Screen, Pause Menu, and Mission Log (INTEL 5th tab) with Operator Cert Ranks (TRAINEE to CPT MASTER), domain/difficulty filters, 5-Q Timed Drill (+150 CR 1×/day Daily Drill Bonus + streak tracker), Untimed Study, Drill Missed review, In-Run Checks ON/OFF toggle, and non-farmable First-Time Mastery CR (+35 / +50 / +75 CR).",
      "Intel Check Audio Cues & Tests: Added playIntelCheckOpen, playIntelAnswerCorrect, and playIntelAnswerWrong synth cues plus KnowledgeCatalog, KnowledgeStore, and IntelCheckIntegration unit test suites."
    ]
  },
  {
    "version": "1.8.0",
    "date": "2027-01-01",
    "headline": "Credits Economy Rebalance: Reduced credit payouts across playfield…",
    "badge": "NEW",
    "highlights": [
      "Credits Economy Rebalance: Reduced credit payouts across playfield shots, boss fights, missions, escalations, achievements, and daily challenge streaks by ~50% (SCORE_DIVISOR_ON_GAME_OVER: 200, Daily Challenge +CR 250–+CR 500), while scaling Pelican Case perk pricing (~1.75×, CR 700–2,650) and field consumables (~1.45×, CR 240–650; th_pcap_dump rebate +60 CR).",
      "Purchasable Pelican Case Equip Slot Expansion: Starting capacity remains 4 active slots; added PELICAN FOAM INSERT (+1 SLOT) in the on-table Armory (CR 2,000 / 3,500 / 5,000 / 7,000) to expand up to 8 slots, clamped to each table's perk count (6 max on Table 1, 8 max on Tables 2, 3, and 5). Updated HUD, Pause, Title, and Armory counters to display dynamic X/Y slots with wrapped portrait slot chips and save-safe extraSlots migration.",
      "TTP Escalation Polish: Replaced the 3D spinning gold EXP orb glyph and all user-facing EXP/XP/EVO copy with TTP (Tactics, Techniques & Procedures), renamed EVO ACCELERATOR → TTP ACCELERATOR (hudTag: 'TTP', keeping internal ID 'evo_accelerator' save-safe), updated 30S TTP HUNT and ESCALATING... / ESCALATED! banners, refreshed Tutorial and Daily Challenge copy, and replaced stale tutorial candidate labels with real Table 1 threat names."
    ]
  },
  {
    "version": "1.7.3",
    "date": "2026-12-31",
    "headline": "Daemon Cove Anti-Stuck Protection: Aligned sweepACoveGuard flush…",
    "badge": "TABLE3",
    "highlights": [
      "Daemon Cove Anti-Stuck Protection: Aligned sweepACoveGuard flush from (280, 376) to (292, 460) to close the top-bevel gap, immediately eject trapped/cove balls clear of Daemon on SWEEPB/SWEEPC transitions, and added continuous escape and SWEEPA dwell-ejection fail-safes.",
      "Imager Rail Upward Orbit Launch: Updated surgeRamp exit impulse to launch upward along the left-orbit chute around the top dome arch ({ x: -0.4, y: -15.8 }) with exit lightning arc and cooldown guard instead of dropping onto the left spinner, while preserving downward FIBER BUS (skyway) exit.",
      "Upper Rollover Projection & Plunger Calibration: Calibrated ML / CL / NA / HA power bands to reachable chute-clearing pulls (<0.71 / <0.81 / <0.91), blocked skyway-entry from hijacking fresh plunger shots, widened capacitorLaunch crown capture, and updated the HUD so the projected lane blinks during drag/flight while any different random Skill Shot lane shows a steady secondary gold hint ring."
    ]
  },
  {
    "version": "1.7.2",
    "date": "2026-12-31",
    "headline": "Complete 16-Bit MITRE Specimen & APT Sprite Atlases (111/111)…",
    "badge": "NEW",
    "highlights": [
      "Complete 16-Bit MITRE Specimen & APT Sprite Atlases (111/111): Generated and packed the final 8 Table 5 OT / ICS sprites (t5_sheet4: SCADA Dropper, HMI Keylogger, RTU Override, Firmware Flash, Volt Typhoon, Xenotime, Kamacite, and Electrum), reaching 100% (111/111) Nano Banana 16-bit SNES sprites across Tables 1 (31/31), 2 (23/23), 3 (25/25), and 5 (32/32)."
    ]
  },
  {
    "version": "1.7.1",
    "date": "2026-12-31",
    "headline": "16-Bit MITRE Specimen & APT Sprite Atlases (103/111): Generated and…",
    "badge": "NEW",
    "highlights": [
      "16-Bit MITRE Specimen & APT Sprite Atlases (103/111): Generated and packed 80 additional Nano Banana 16-bit SNES pixel art sprites, completing 100% of Table 1 Threat Hunting (31/31), Table 2 Pentesting (23/23), and Table 3 Incident Response (25/25) plus 24/32 of Table 5 OT / ICS (only final sheet t5_sheet4 / 8 sprites remaining after image-generation quota reset)."
    ]
  },
  {
    "version": "1.7.0",
    "date": "2026-12-30",
    "headline": "Cyberpunk / VHS Lo-Fi SFX Overhaul: Created CyberSfxVoices.ts…",
    "badge": "AUDIO",
    "highlights": [
      "Cyberpunk / VHS Lo-Fi SFX Overhaul: Created CyberSfxVoices.ts procedural analog synth module (detuned sweeps, swept filtered noise, polyphonic chords, telemetry bursts), added a dedicated 'special' VHS tape slapback FX send strictly isolated inside categoryBusGains.special, and added musicDuckGain smart ducking for major spawns (ae0497f).",
      "Table-Themed Playfield & Legacy Prop Re-Voicing: Kept flippers/core mechanicals bone-dry and crisp while theming bumpers, slingshots, spinners, ramps, kickbacks, and legacy prop cues across Tables 1–5 (SOC sonar, Red-Team crackle, Forensic arc snap, Fantasy synth bell, OT industrial relay).",
      "3-Tier Threat, Mini-Boss, Boss Arena & CPT Cues: Added classifyThreatAudioTier Malware vs. APT/Rare alerts (fixing missing encounter alerts on Tables 3–5), per-table playMiniBossSpawn, bespoke 10-event playTableBossCue (including Phase-2 Enraged overload & victory fanfares across all 5 tables), playMultiballLaunch, playRoeWaiverDeflect, grade-scaled playMissionCompleteFanfare, Armory playUiDenied / playPerkToggle, pocket playConsumableDeploy, and expanded auditSpecialSfxRouting() + CyberSfx.test.ts."
    ]
  },
  {
    "version": "1.6.0",
    "date": "2026-12-30",
    "headline": "MITRE Specimen Atlas & Packer: Added zero-dependency…",
    "badge": "NEW",
    "highlights": [
      "MITRE Specimen Atlas & Packer: Added zero-dependency scripts/pack-specimen-atlases.mjs with JPEG-safe chroma-keying/despill; generated and packed 23 crisp 16-bit SNES sprites into table1-compendium-atlas.png (896×640) with remaining 12 sheets ready to pack once image generation quota resets.",
      "Threat Intel & Upgrade Sprites: Replaced all placeholder SPECIMEN X-XX evolution chain names across active tables with real malware/APT names, wired pixelated atlas sprites/silhouettes into Threat Intel and Upgrade Picker, and fixed the 3-arg drawSpecimenSprite overload for Tables 2/3 & Upgrade Mode.",
      "Armory Overhaul (Equippables + Table-Unique Field Consumables): Split on-table Armory into Pelican Case (persistent equippables, renaming disk_imaging display label to WRITE-BLOCKER RIG) and Consumables (4 shared + 3 table-unique items per active table, including IOC Feed Pack, CLI Command Macro, Disk Cloning Rig, and Passive Network Tap) with run-scoped Field Pocket (0/2), bottom-left [C] HUD deploy pill, ROE Waiver tilt absorption, and save/load persistence.",
      "Strict Feature-Specific Mission Tasking & Beacons: Removed universal off-target +1 mission fallback, wired reportMissionEvent across every interactive feature on Tables 1, 2, 3, and 5, tailored table-specific feature labels and hit counts, and added pulsing world-space MissionBeaconRenderer reticles, off-screen directional edge arrows, NEXT TASK banners, and highlighted HUD feature pills.",
      "Changelog Git-Drift Guardrail: Added --check-git-drift and --draft-unreleased to scripts/sync-changelog.mjs, plus .githooks/pre-push and changelog:check / changelog:draft / hooks:install npm scripts."
    ]
  },
  {
    "version": "1.5.0",
    "date": "2026-12-30",
    "headline": "Overhauled the procedural soundtrack with VHS lo-fi synthwave and…",
    "badge": "AUDIO",
    "highlights": [
      "Overhauled the procedural soundtrack with VHS lo-fi synthwave and electronica arrangements (ee59048).",
      "Overhauled Threat Hunting table and APT29 arena with a 16-bit SOC pixel-art backdrop, apron foreground, and overlays (3e02ef6).",
      "Overhauled Pentesting table into a 16-bit SNES Red-Team Exploit Foundry with hybrid overlays and FIN7 boss sheet (6301761).",
      "Overhauled Incident Response table into a DFIR Containment & Forensics Lab with hybrid overlays and Lazarus boss sheet (c43979f).",
      "Overhauled OT / ICS table into a 16-bit SNES SCADA control deck with hybrid overlays and Sandworm boss sheet (61d8800)."
    ]
  },
  {
    "version": "1.4.0",
    "date": "2026-12-29",
    "headline": "Replaced Mart with Armory across all tables and bonus roulettes…",
    "badge": "NEW",
    "highlights": [
      "Replaced Mart with Armory across all tables and bonus roulettes; renamed Pelican Case Toolset with Armory-only purchasing and equip/lock-only access from Pause and Selection screens.",
      "Swapped Mission Log (Achievements, Grades, AAR History, MITRE TTPs) and Threat Intel (4-table 111-encounter Capture Compendium) and added a live Mission Phases & Sub-Tasks checklist to the Pause menu.",
      "Upgraded the Title Screen with drifting miniature mission orb emblems and pronounced Matrix binary rain, rebalanced Selection Menu layout (NEW GAME beside MISSION LOG), and fixed Pause → Pelican Case Toolset z-index stacking."
    ]
  },
  {
    "version": "1.3.0",
    "date": "2026-12-29",
    "headline": "True 3D dual-pole rolling Crew Sync balls, unified tactical Mission…",
    "badge": "FEEL",
    "highlights": [
      "True 3D dual-pole rolling Crew Sync balls, unified tactical Mission Emblems on Title & Selection screens, borderless Selection topbar, and OT Gunmetal Steel aesthetic with elevated 5-site ICS selector.",
      "Replaced legacy targets with real-world APT Bosses, 32-entry Threat Actors & Malware codex, and 111 mission-aligned malware encounters."
    ]
  },
  {
    "version": "1.2.0",
    "date": "2026-12-29",
    "headline": "Redesigned all 4 Crew Sync rolling spheres (FORMING, STORMING…",
    "badge": "FEEL",
    "highlights": [
      "Redesigned all 4 Crew Sync rolling spheres (FORMING, STORMING, NORMING, PERFORMING) and replaced legacy center playfield, arc, and HUD ball motifs."
    ]
  },
  {
    "version": "1.1.0",
    "date": "2026-12-28",
    "headline": "Cyber Protection Team (CPT) mission overhaul: 4 active tables…",
    "badge": "NEW",
    "highlights": [
      "Cyber Protection Team (CPT) mission overhaul: 4 active tables (Threat Hunting, Pentesting, Incident Response, OT/ICS with 5-facility selector) plus Pending placeholder.",
      "Added 4-lane Crew Sync rollovers, sequential Prep/Exec/Post-Mission objectives, timed AAR tallies & persisted S/A/B/C Log Grades, lockable passive Toolset perks, and mode-scoped ROE enforcement."
    ]
  },
  {
    "version": "1.0.0",
    "date": "2026-12-28",
    "headline": "Theme-agnostic 5-table retro arcade pinball starter baseline…",
    "badge": "NEW",
    "highlights": [
      "Theme-agnostic 5-table retro arcade pinball starter baseline (table1–table5) with full Matter.js physics, 3D rolling ball kinematics, and zero external IP references.",
      "Complete gameplay loop across all 5 tables: Boss Arenas, Capture Mode, 5-tab Compendium (31/23/25/30/32 specimen slots), Upgrade Mode, Item Shop (8 mods + 9 consumables), Daily Challenges, Career Achievements, and per-table Save/Resume slots.",
      "Procedural Web Audio SFX and 5 table-specific Lo-Fi ambient soundtracks with per-table Jukebox unlocks and background-tab suspend.",
      "Drop-in labeled placeholder PNG sprite atlases, boss animation sheets, PWA icons, and scripts/generate-placeholders.mjs generator."
    ]
  }
];
