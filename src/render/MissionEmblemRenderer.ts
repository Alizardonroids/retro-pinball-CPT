import type { TableSlotId } from '../config/tables';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  return el;
}

/**
 * Shared crisp tactical mission emblems rendered identically across
 * the Title Attract Screen (Canvas 2D) and Selection Screen (SVG).
 * Zero shadowBlur used anywhere in Canvas drawing.
 */
export function drawMissionEmblemCanvas(
  ctx: CanvasRenderingContext2D,
  tableId: TableSlotId,
  cx: number,
  cy: number,
  radius: number,
  accent: string,
  nowMs = 0,
): void {
  const s = radius / 28;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  if (tableId === 'table1') {
    // Threat Hunting: Concentric radar sweep + crosshair reticle + target blip
    ctx.fillStyle = '#091E33';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();

    // Subtle sweep wedge
    const sweepAngle = ((nowMs * 0.0014) % (Math.PI * 2)) - Math.PI * 0.5;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 22, sweepAngle - 0.55, sweepAngle);
    ctx.closePath();
    ctx.fillStyle = 'rgba(62, 196, 212, 0.28)';
    ctx.fill();
    ctx.restore();

    // Concentric radar rings
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(199, 247, 255, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshair reticle axes & ticks
    ctx.strokeStyle = '#C7F7FF';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.lineTo(-9, 0);
    ctx.moveTo(9, 0);
    ctx.lineTo(24, 0);
    ctx.moveTo(0, -24);
    ctx.lineTo(0, -9);
    ctx.moveTo(0, 9);
    ctx.lineTo(0, 24);
    ctx.stroke();

    // Center pip & detected beacon blip
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.arc(9.5, -8.5, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#091E33';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (tableId === 'table2') {
    // Pentesting: Breach terminal window frame + >_ prompt + exploit lightning bolt
    ctx.fillStyle = '#260C08';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();

    // Terminal frame
    ctx.fillStyle = '#160705';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(-19, -15, 38, 30);
    ctx.fill();
    ctx.stroke();

    // Title bar
    ctx.fillStyle = '#4E1A12';
    ctx.fillRect(-18, -14, 36, 7);
    ctx.fillStyle = '#F2643B';
    ctx.beginPath();
    ctx.arc(-13.5, -10.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFE073';
    ctx.beginPath();
    ctx.arc(-8.2, -10.5, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Terminal prompt >_
    ctx.strokeStyle = '#FFF2D6';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-13.5, -1.5);
    ctx.lineTo(-6.5, 3.5);
    ctx.lineTo(-13.5, 8.5);
    ctx.moveTo(-4, 9);
    ctx.lineTo(2.5, 9);
    ctx.stroke();

    // Exploit lightning bolt
    ctx.fillStyle = '#FFE073';
    ctx.strokeStyle = '#160705';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(11, -11);
    ctx.lineTo(3, 2);
    ctx.lineTo(9.5, 2);
    ctx.lineTo(4.5, 16);
    ctx.lineTo(16.5, -1.5);
    ctx.lineTo(10, -1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (tableId === 'table3') {
    // Incident Response: Containment shield + triage telemetry EKG pulse
    ctx.fillStyle = '#11192B';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();

    // Heraldic containment shield
    ctx.fillStyle = '#192642';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.lineTo(17, -14);
    ctx.lineTo(15, 4);
    ctx.quadraticCurveTo(10, 17, 0, 22);
    ctx.quadraticCurveTo(-10, 17, -15, 4);
    ctx.lineTo(-17, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner shield trim
    ctx.strokeStyle = 'rgba(255, 248, 204, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(12, -10.5);
    ctx.lineTo(10.8, 3);
    ctx.quadraticCurveTo(7.2, 12.2, 0, 16.5);
    ctx.quadraticCurveTo(-7.2, 12.2, -10.8, 3);
    ctx.lineTo(-12, -10.5);
    ctx.closePath();
    ctx.stroke();

    // Telemetry pulse waveform
    ctx.strokeStyle = '#5CE1E6';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, 1.5);
    ctx.lineTo(-6, 1.5);
    ctx.lineTo(-3, -8.5);
    ctx.lineTo(1.8, 9.5);
    ctx.lineTo(5.8, -3.5);
    ctx.lineTo(8.5, 1.5);
    ctx.lineTo(12.2, 1.5);
    ctx.stroke();

    // Central alert core dot
    ctx.fillStyle = '#FFF8CC';
    ctx.beginPath();
    ctx.arc(0, -13, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (tableId === 'table4') {
    // Mock Mission / Cyber Range: Hexagonal range frame + holo-crosshair target
    ctx.fillStyle = '#0A2215';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();

    // Cyber Range hex frame
    ctx.fillStyle = '#0E2F1B';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const hx = Math.cos(a) * 21;
      const hy = Math.sin(a) * 21;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Concentric holo-radar rings
    ctx.strokeStyle = '#8CE673';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
    ctx.stroke();

    // 4 tactical crosshair ticks
    ctx.strokeStyle = '#E6FFEC';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(0, -8);
    ctx.moveTo(0, 8);
    ctx.lineTo(0, 16);
    ctx.moveTo(-16, 0);
    ctx.lineTo(-8, 0);
    ctx.moveTo(8, 0);
    ctx.lineTo(16, 0);
    ctx.stroke();

    // Bright center pip
    ctx.fillStyle = '#F2C94C';
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // OT / ICS: Brushed gunmetal steel industrial gear + embedded PLC circuit node
    ctx.fillStyle = '#1E252E';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();

    // 8-tooth machined steel cog
    const teeth = 8;
    ctx.fillStyle = '#9FB0C4';
    ctx.strokeStyle = '#11161D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const base = (i / teeth) * Math.PI * 2;
      const a0 = base - 0.19;
      const a1 = base - 0.12;
      const a2 = base + 0.12;
      const a3 = base + 0.19;
      const rIn = 15.5;
      const rOut = 22.5;
      if (i === 0) ctx.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      else ctx.lineTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      ctx.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
      ctx.lineTo(Math.cos(a2) * rOut, Math.sin(a2) * rOut);
      ctx.lineTo(Math.cos(a3) * rIn, Math.sin(a3) * rIn);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner bevel recess
    ctx.fillStyle = '#2A333E';
    ctx.strokeStyle = '#11161D';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 12.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4 PLC circuit trace pins
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(-5.5, 0);
    ctx.moveTo(5.5, 0);
    ctx.lineTo(11, 0);
    ctx.moveTo(0, -11);
    ctx.lineTo(0, -5.5);
    ctx.moveTo(0, 5.5);
    ctx.lineTo(0, 11);
    ctx.stroke();

    // Embedded PLC IC chip core
    ctx.fillStyle = '#121820';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.rect(-5.5, -5.5, 11, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Matching SVG tactical mission emblem for the Selection Screen cards.
 */
export function createMissionEmblemSvg(tableId: TableSlotId, accent: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 64 64',
    class: 'title-emblem-svg',
    'aria-hidden': 'true',
  }) as SVGSVGElement;

  if (tableId === 'table1') {
    svg.append(
      svgEl('circle', { cx: '32', cy: '32', r: '28', fill: '#091E33', stroke: accent, 'stroke-width': '3' }),
      svgEl('path', {
        d: 'M32 32 L32 10 A22 22 0 0 1 51 21 Z',
        fill: 'rgba(62, 196, 212, 0.28)',
      }),
      svgEl('circle', { cx: '32', cy: '32', r: '21', fill: 'none', stroke: accent, 'stroke-width': '2' }),
      svgEl('circle', {
        cx: '32',
        cy: '32',
        r: '12.5',
        fill: 'none',
        stroke: '#C7F7FF',
        'stroke-width': '1.4',
        opacity: '0.5',
      }),
      svgEl('path', {
        d: 'M8 32 H23 M41 32 H56 M32 8 V23 M32 41 V56',
        stroke: '#C7F7FF',
        'stroke-width': '2',
        'stroke-linecap': 'round',
      }),
      svgEl('circle', { cx: '32', cy: '32', r: '3.2', fill: accent }),
      svgEl('circle', { cx: '41.5', cy: '23.5', r: '3.4', fill: '#FFE066', stroke: '#091E33', 'stroke-width': '1.2' }),
    );
    return svg;
  }

  if (tableId === 'table2') {
    svg.append(
      svgEl('circle', { cx: '32', cy: '32', r: '28', fill: '#260C08', stroke: accent, 'stroke-width': '3' }),
      svgEl('rect', {
        x: '13',
        y: '17',
        width: '38',
        height: '30',
        fill: '#160705',
        stroke: accent,
        'stroke-width': '2',
      }),
      svgEl('rect', { x: '14', y: '18', width: '36', height: '7', fill: '#4E1A12' }),
      svgEl('circle', { cx: '18.5', cy: '21.5', r: '1.8', fill: '#F2643B' }),
      svgEl('circle', { cx: '23.8', cy: '21.5', r: '1.8', fill: '#FFE073' }),
      svgEl('path', {
        d: 'M18.5 30.5 L25.5 35.5 L18.5 40.5 M28 41 H34.5',
        fill: 'none',
        stroke: '#FFF2D6',
        'stroke-width': '2.6',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
      svgEl('polygon', {
        points: '43,21 35,34 41.5,34 36.5,48 48.5,30.5 42,30.5',
        fill: '#FFE073',
        stroke: '#160705',
        'stroke-width': '1.6',
        'stroke-linejoin': 'round',
      }),
    );
    return svg;
  }

  if (tableId === 'table3') {
    svg.append(
      svgEl('circle', { cx: '32', cy: '32', r: '28', fill: '#11192B', stroke: accent, 'stroke-width': '3' }),
      svgEl('path', {
        d: 'M32 11 L49 18 L47 36 Q42 49 32 54 Q22 49 17 36 L15 18 Z',
        fill: '#192642',
        stroke: accent,
        'stroke-width': '2.5',
        'stroke-linejoin': 'round',
      }),
      svgEl('path', {
        d: 'M32 16 L44 21.5 L42.8 35 Q39.2 44.2 32 48.5 Q24.8 44.2 21.2 35 L20 21.5 Z',
        fill: 'none',
        stroke: '#FFF8CC',
        'stroke-width': '1.1',
        opacity: '0.38',
      }),
      svgEl('polyline', {
        points: '20,33.5 26,33.5 29,23.5 33.8,41.5 37.8,28.5 40.5,33.5 44.2,33.5',
        fill: 'none',
        stroke: '#5CE1E6',
        'stroke-width': '2.6',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
      svgEl('circle', { cx: '32', cy: '19', r: '2', fill: '#FFF8CC' }),
    );
    return svg;
  }

  if (tableId === 'table4') {
    svg.append(
      svgEl('circle', { cx: '32', cy: '32', r: '28', fill: '#0A2215', stroke: accent, 'stroke-width': '3' }),
      svgEl('polygon', {
        points: '32,11 50,21.5 50,42.5 32,53 14,42.5 14,21.5',
        fill: '#0E2F1B',
        stroke: accent,
        'stroke-width': '2.2',
      }),
      svgEl('circle', { cx: '32', cy: '32', r: '12', fill: 'none', stroke: '#8CE673', 'stroke-width': '1.8' }),
      svgEl('circle', { cx: '32', cy: '32', r: '6.5', fill: 'none', stroke: accent, 'stroke-width': '1.4' }),
      svgEl('line', { x1: '32', y1: '16', x2: '32', y2: '24', stroke: '#E6FFEC', 'stroke-width': '2' }),
      svgEl('line', { x1: '32', y1: '40', x2: '32', y2: '48', stroke: '#E6FFEC', 'stroke-width': '2' }),
      svgEl('line', { x1: '16', y1: '32', x2: '24', y2: '32', stroke: '#E6FFEC', 'stroke-width': '2' }),
      svgEl('line', { x1: '40', y1: '32', x2: '48', y2: '32', stroke: '#E6FFEC', 'stroke-width': '2' }),
      svgEl('circle', { cx: '32', cy: '32', r: '2.8', fill: '#F2C94C' }),
    );
    return svg;
  }

  // table5 — OT / ICS: gunmetal industrial gear + embedded PLC circuit node
  const teeth = 8;
  const pts: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const base = (i / teeth) * Math.PI * 2;
    const rIn = 15.5;
    const rOut = 22.5;
    const angles = [base - 0.19, base - 0.12, base + 0.12, base + 0.19];
    const radii = [rIn, rOut, rOut, rIn];
    for (let j = 0; j < 4; j++) {
      pts.push(
        `${(32 + Math.cos(angles[j]) * radii[j]).toFixed(1)},${(32 + Math.sin(angles[j]) * radii[j]).toFixed(1)}`,
      );
    }
  }
  svg.append(
    svgEl('circle', { cx: '32', cy: '32', r: '28', fill: '#1E252E', stroke: '#8EA2B8', 'stroke-width': '3' }),
    svgEl('polygon', {
      points: pts.join(' '),
      fill: '#9FB0C4',
      stroke: '#11161D',
      'stroke-width': '2',
      'stroke-linejoin': 'round',
    }),
    svgEl('circle', { cx: '32', cy: '32', r: '12.2', fill: '#2A333E', stroke: '#11161D', 'stroke-width': '1.6' }),
    svgEl('path', {
      d: 'M21 32 H26.5 M37.5 32 H43 M32 21 V26.5 M32 37.5 V43',
      stroke: accent,
      'stroke-width': '2',
      'stroke-linecap': 'round',
    }),
    svgEl('rect', {
      x: '26.5',
      y: '26.5',
      width: '11',
      height: '11',
      fill: '#121820',
      stroke: accent,
      'stroke-width': '1.6',
    }),
    svgEl('circle', { cx: '32', cy: '32', r: '2.3', fill: accent }),
  );
  return svg;
}
