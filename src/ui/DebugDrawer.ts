import { DEFAULT_TUNING } from '../config/constants';
import type { GameState } from '../game/GameState';
import type { Table1Engine } from '../game/tables/Table1Engine';

export class DebugDrawer {
  private readonly root: HTMLElement;
  private readonly engine: Table1Engine;
  private readonly state: GameState;
  private readonly panel: HTMLDivElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly telemetryEl: HTMLDivElement;

  private isOpen = false;
  private tableAwareButtons: Array<{ btn: HTMLButtonElement; defaultLabel: string; table5Label: string }> = [];
  private gravityInput!: HTMLInputElement;
  private gravityVal!: HTMLSpanElement;
  private flipperInput!: HTMLInputElement;
  private flipperVal!: HTMLSpanElement;
  private bumperInput!: HTMLInputElement;
  private bumperVal!: HTMLSpanElement;
  private cameraInput!: HTMLInputElement;
  private cameraVal!: HTMLSpanElement;

  constructor(root: HTMLElement, engine: Table1Engine, state: GameState) {
    this.root = root;
    this.engine = engine;
    this.state = state;

    this.toggleBtn = document.createElement('button');
    this.toggleBtn.type = 'button';
    this.toggleBtn.className = 'debug-toggle-btn';
    this.toggleBtn.setAttribute('aria-expanded', 'false');
    this.toggleBtn.textContent = 'DEBUG [+]';
    this.toggleBtn.addEventListener('click', () => this.toggle());

    this.panel = document.createElement('div');
    this.panel.className = 'debug-panel hidden';

    const header = document.createElement('div');
    header.className = 'debug-header';
    const headerTitle = document.createElement('span');
    headerTitle.textContent = 'LIVE PHYSICS TUNING';
    const headerHz = document.createElement('span');
    headerHz.textContent = '120HZ';
    header.append(headerTitle, headerHz);
    this.panel.appendChild(header);

    const gRow = this.createSliderRow('gravityY', 0.5, 2.0, 0.05, engine.tuning.gravityY, (v) => {
      engine.setGravityY(v);
    });
    this.gravityInput = gRow.input;
    this.gravityVal = gRow.valEl;
    this.panel.appendChild(gRow.row);

    const fRow = this.createSliderRow(
      'flipper upSpeedRad',
      0.15,
      0.65,
      0.01,
      engine.tuning.flipperUpSpeedRad,
      (v) => {
        engine.tuning.flipperUpSpeedRad = v;
      },
    );
    this.flipperInput = fRow.input;
    this.flipperVal = fRow.valEl;
    this.panel.appendChild(fRow.row);

    const bRow = this.createSliderRow(
      'bumperKickSpeed',
      5.0,
      18.0,
      0.5,
      engine.tuning.bumperKickSpeed,
      (v) => {
        engine.tuning.bumperKickSpeed = v;
      },
    );
    this.bumperInput = bRow.input;
    this.bumperVal = bRow.valEl;
    this.panel.appendChild(bRow.row);

    const cRow = this.createSliderRow(
      'cameraLerp',
      0.04,
      0.3,
      0.01,
      engine.tuning.cameraLerp,
      (v) => {
        engine.tuning.cameraLerp = v;
      },
    );
    this.cameraInput = cRow.input;
    this.cameraVal = cRow.valEl;
    this.panel.appendChild(cRow.row);

    this.telemetryEl = document.createElement('div');
    this.telemetryEl.className = 'debug-telemetry';
    this.panel.appendChild(this.telemetryEl);

    const actions = document.createElement('div');
    actions.className = 'debug-actions';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'debug-action-btn';
    resetBtn.textContent = 'RESET DEFAULTS';
    resetBtn.addEventListener('click', () => this.resetDefaults());

    const testRampBtn = document.createElement('button');
    testRampBtn.type = 'button';
    testRampBtn.className = 'debug-action-btn';
    testRampBtn.textContent = 'TEST RAMP';
    testRampBtn.addEventListener('click', () => this.engine.triggerTestRampShot());

    const testMartBtn = document.createElement('button');
    testMartBtn.type = 'button';
    testMartBtn.className = 'debug-action-btn';
    testMartBtn.textContent = 'TEST ARMORY';
    testMartBtn.addEventListener('click', () => this.engine.triggerTestItemShop());

    const testSideBossABtn = document.createElement('button');
    testSideBossABtn.type = 'button';
    testSideBossABtn.className = 'debug-action-btn';
    testSideBossABtn.textContent = 'BOTNET';
    testSideBossABtn.addEventListener('click', () => this.engine.triggerTestSideBossA());

    const testVariantSideBossBtn = document.createElement('button');
    testVariantSideBossBtn.type = 'button';
    testVariantSideBossBtn.className = 'debug-action-btn';
    testVariantSideBossBtn.textContent = 'CRIT BOTNET';
    testVariantSideBossBtn.addEventListener('click', () => this.engine.triggerTestSideBossA(true));

    const testBoss1CoreBtn = document.createElement('button');
    testBoss1CoreBtn.type = 'button';
    testBoss1CoreBtn.className = 'debug-action-btn';
    testBoss1CoreBtn.textContent = 'C2 CORE';
    testBoss1CoreBtn.addEventListener('click', () => this.engine.triggerTestBoss1Core());

    const testWhirlpoolBtn = document.createElement('button');
    testWhirlpoolBtn.type = 'button';
    testWhirlpoolBtn.className = 'debug-action-btn';
    testWhirlpoolBtn.textContent = 'DATA SINK';
    testWhirlpoolBtn.addEventListener('click', () => this.engine.triggerTestWhirlpool());

    const testMiniBossABtn = document.createElement('button');
    testMiniBossABtn.type = 'button';
    testMiniBossABtn.className = 'debug-action-btn';
    testMiniBossABtn.textContent = 'CYBER WORM';
    testMiniBossABtn.addEventListener('click', () => this.engine.triggerTestMiniBossA());

    const testCatchBtn = document.createElement('button');
    testCatchBtn.type = 'button';
    testCatchBtn.className = 'debug-action-btn';
    testCatchBtn.textContent = 'CAPTURE MODE';
    testCatchBtn.addEventListener('click', () => this.engine.triggerTestCatchMode());

    const testSkywayBtn = document.createElement('button');
    testSkywayBtn.type = 'button';
    testSkywayBtn.className = 'debug-action-btn';
    testSkywayBtn.textContent = 'SKYWAY';
    testSkywayBtn.addEventListener('click', () => this.engine.debugLaunchSkyway());

    const testTableBoss1Btn = document.createElement('button');
    testTableBoss1Btn.type = 'button';
    testTableBoss1Btn.className = 'debug-action-btn';
    testTableBoss1Btn.textContent = 'APT DRONE';
    testTableBoss1Btn.addEventListener('click', () => this.engine.debugStartTableBoss1Boss());

    const testAbyssalBossBtn = document.createElement('button');
    testAbyssalBossBtn.type = 'button';
    testAbyssalBossBtn.className = 'debug-action-btn';
    testAbyssalBossBtn.textContent = 'C2 BOSS';
    testAbyssalBossBtn.addEventListener('click', () => this.engine.debugStartAbyssalBoss());

    this.tableAwareButtons = [
      { btn: testRampBtn, defaultLabel: 'TEST RAMP', table5Label: 'UPLINK BUS' },
      { btn: testMartBtn, defaultLabel: 'TEST ARMORY', table5Label: 'OT ARMORY' },
      { btn: testSideBossABtn, defaultLabel: 'BOTNET', table5Label: 'BUS MULTI' },
      { btn: testBoss1CoreBtn, defaultLabel: 'C2 CORE', table5Label: 'PLC CORE' },
      { btn: testWhirlpoolBtn, defaultLabel: 'DATA SINK', table5Label: 'BUS VORTEX' },
      { btn: testSkywayBtn, defaultLabel: 'SKYWAY', table5Label: 'OT BUSWAY' },
      { btn: testTableBoss1Btn, defaultLabel: 'APT DRONE', table5Label: 'FROSTYGOOP' },
      { btn: testAbyssalBossBtn, defaultLabel: 'C2 BOSS', table5Label: 'SANDWORM' },
    ];
    this.syncTableAwareLabels();

    const testEvoBtn = document.createElement('button');
    testEvoBtn.type = 'button';
    testEvoBtn.className = 'debug-action-btn';
    testEvoBtn.textContent = 'UPG MODE';
    testEvoBtn.addEventListener('click', () => {
      // Ensure at least 1 starter is caught on the active table so Upgrade Picker opens immediately
      const tbl = this.state.activeTableId;
      if (tbl === 'table1') this.state.table1Compendium.markCaught('t1_01', false);
      else if (tbl === 'table2') this.state.table2Compendium.markCaught('t2_01', false);
      else if (tbl === 'table3') this.state.table3Compendium.markCaught('t3_01', false);
      else if (tbl === 'table4') this.state.table4Compendium.markCaught('t4_01', false);
      else if (tbl === 'table5') this.state.table5Compendium.markCaught('t5_01', false);
      if (this.state.phase === 'READY') this.state.phase = 'PLAYING';
      this.state.upgradeModeQueued = true;
    });

    const resetDexBtn = document.createElement('button');
    resetDexBtn.type = 'button';
    resetDexBtn.className = 'debug-action-btn danger';
    resetDexBtn.textContent = 'RESET IDX';
    resetDexBtn.addEventListener('click', () => {
      if (!window.confirm('Reset TABLE 1 COMPENDIUM progress? This cannot be undone.')) return;
      this.state.table1Compendium.resetAll();
    });

    const resetMartBtn = document.createElement('button');
    resetMartBtn.type = 'button';
    resetMartBtn.className = 'debug-action-btn danger';
    resetMartBtn.textContent = 'RESET ARMORY';
    resetMartBtn.addEventListener('click', () => {
      if (!window.confirm(`Reset ${this.state.activeTableId.toUpperCase()} Item Shop wallet and permanent mods? This cannot be undone.`)) return;
      this.state.shopStore.resetTable(this.state.activeTableId);
      this.state.itemShopOpen = false;
      this.engine.syncHardwareMods();
    });

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'debug-action-btn danger';
    restartBtn.textContent = 'NEW GAME';
    restartBtn.addEventListener('click', () => this.engine.restartGame());

    actions.appendChild(resetBtn);
    actions.appendChild(testRampBtn);
    actions.appendChild(testMartBtn);
    actions.appendChild(testSideBossABtn);
    actions.appendChild(testVariantSideBossBtn);
    actions.appendChild(testBoss1CoreBtn);
    actions.appendChild(testWhirlpoolBtn);
    actions.appendChild(testMiniBossABtn);
    actions.appendChild(testCatchBtn);
    actions.appendChild(testSkywayBtn);
    actions.appendChild(testTableBoss1Btn);
    actions.appendChild(testAbyssalBossBtn);
    actions.appendChild(testEvoBtn);
    actions.appendChild(resetDexBtn);
    actions.appendChild(resetMartBtn);
    actions.appendChild(restartBtn);
    this.panel.appendChild(actions);

    this.root.appendChild(this.toggleBtn);
    this.root.appendChild(this.panel);
  }

  private createSliderRow(
    labelText: string,
    min: number,
    max: number,
    step: number,
    initial: number,
    onChange: (val: number) => void,
  ): { row: HTMLDivElement; input: HTMLInputElement; valEl: HTMLSpanElement } {
    const row = document.createElement('div');
    row.className = 'debug-row';

    const label = document.createElement('label');
    const nameSpan = document.createElement('span');
    nameSpan.textContent = labelText;

    const valEl = document.createElement('span');
    valEl.className = 'val';
    valEl.textContent = initial.toFixed(2);

    label.appendChild(nameSpan);
    label.appendChild(valEl);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(initial);
    input.addEventListener('input', () => {
      const parsed = Number.parseFloat(input.value);
      valEl.textContent = parsed.toFixed(2);
      onChange(parsed);
    });

    row.appendChild(label);
    row.appendChild(input);
    return { row, input, valEl };
  }

  private resetDefaults(): void {
    this.engine.setGravityY(DEFAULT_TUNING.gravityY);
    this.engine.tuning.flipperUpSpeedRad = DEFAULT_TUNING.flipperUpSpeedRad;
    this.engine.tuning.bumperKickSpeed = DEFAULT_TUNING.bumperKickSpeed;
    this.engine.tuning.cameraLerp = DEFAULT_TUNING.cameraLerp;

    this.gravityInput.value = String(DEFAULT_TUNING.gravityY);
    this.gravityVal.textContent = DEFAULT_TUNING.gravityY.toFixed(2);
    this.flipperInput.value = String(DEFAULT_TUNING.flipperUpSpeedRad);
    this.flipperVal.textContent = DEFAULT_TUNING.flipperUpSpeedRad.toFixed(2);
    this.bumperInput.value = String(DEFAULT_TUNING.bumperKickSpeed);
    this.bumperVal.textContent = DEFAULT_TUNING.bumperKickSpeed.toFixed(2);
    this.cameraInput.value = String(DEFAULT_TUNING.cameraLerp);
    this.cameraVal.textContent = DEFAULT_TUNING.cameraLerp.toFixed(2);
  }

  private syncTableAwareLabels(): void {
    const isTable5 = this.state.activeTableId === 'table5';
    for (const item of this.tableAwareButtons) {
      const next = isTable5 ? item.table5Label : item.defaultLabel;
      if (item.btn.textContent !== next) {
        item.btn.textContent = next;
      }
    }
  }

  toggle(): void {
    this.isOpen = !this.isOpen;
    this.panel.classList.toggle('hidden', !this.isOpen);
    this.toggleBtn.setAttribute('aria-expanded', String(this.isOpen));
    this.toggleBtn.textContent = this.isOpen ? 'DEBUG [-]' : 'DEBUG [+]';
    if (this.isOpen) {
      this.syncTableAwareLabels();
    }
  }

  updateTelemetry(): void {
    if (!this.isOpen) return;
    this.syncTableAwareLabels();
    const t = this.engine.getTelemetry();
    const mask = this.engine.ball.collisionFilter.mask;
    const layer = t.onRamp ? `WALL|RAMP (${mask})` : `WALL|PLAY (${mask})`;
    const gate = this.engine.plungerGateOpen ? 'OPEN' : 'SHUT';
    const lanes = this.engine.topLanes.map((l) => (l.lit ? l.label : '-')).join('');
    const arc = this.engine.bottomLanes.map((l) => (l.lit ? l.label : '-')).join('');
    const martStatus = this.state.itemShopOpen ? 'OPEN' : 'LOCK';
    const credits = this.state.shopStore.getBalance();
    const stageName = this.state.getBallColorTheme().name;
    const speedScale = this.state.getBallSpeedScale().toFixed(2);
    this.telemetryEl.textContent =
      `BALL : (${t.ballX.toFixed(1)}, ${t.ballY.toFixed(1)})\n` +
      `VEL  : (${t.ballVx.toFixed(1)}, ${t.ballVy.toFixed(1)}) SPD ${t.ballSpeed.toFixed(1)}\n` +
      `STAGE: ${stageName} (${speedScale}X)  GATE: ${gate}\n` +
      `MASK : ${layer}  TOP:${lanes} BOT:${arc}\n` +
      `STATE: ${t.phase}  SHOP:${martStatus}  CR:${credits}`;
  }
}
