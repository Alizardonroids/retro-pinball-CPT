export interface CrispFlipperDrawOpts {
  pivotX: number;
  pivotY: number;
  angle: number;
  length: number;
  thickness: number;
  side: 'left' | 'right';
  variant: 'table2' | 'table1' | 'table3' | 'table4' | 'table5';
}

/**
 * Draws a crisp, authentic tapered retro pinball bat flipper:
 * rounded wider pivot hub tapering smoothly to a narrower rounded tip,
 * wrapped in a dark bezel outline, vibrant rubber bumper sleeve,
 * beveled two-tone metallic-ivory blade with specular ridge, and metallic pivot bolt.
 */
export function drawCrispFlipper(
  ctx: CanvasRenderingContext2D,
  opts: CrispFlipperDrawOpts,
): void {
  const { pivotX, pivotY, angle, length, thickness, side, variant } = opts;
  const reach = length - thickness;
  const rPivot = thickness * 0.56;
  const rTip = thickness * 0.36;
  const isFire = variant === 'table2';
  const isElectric = variant === 'table3';
  const isGrass = variant === 'table4';
  const isSteel = variant === 'table5';

  const outlineColor = isFire
    ? '#120403'
    : isElectric
      ? '#070B14'
      : isGrass
        ? '#06150B'
        : isSteel
          ? '#0A0F16'
          : '#06111D';
  const rubberColor = isFire
    ? '#E63E26'
    : isElectric
      ? '#29B6C9'
      : isGrass
        ? '#39B55C'
        : isSteel
          ? '#4FAEC4'
          : '#20A4D8';
  const rubberHighlight = isFire
    ? '#FF8A5B'
    : isElectric
      ? '#8AF4FF'
      : isGrass
        ? '#A6F58C'
        : isSteel
          ? '#B8F6FF'
          : '#7CE6FF';
  const bladeBase = isFire
    ? '#F4DFC0'
    : isElectric
      ? '#F5E7B8'
      : isGrass
        ? '#EFF5DC'
        : isSteel
          ? '#CBD7E6'
          : '#DCEFF5';
  const bladeBright = isFire
    ? '#FFF8EB'
    : isElectric
      ? '#FFFBEB'
      : isGrass
        ? '#FAFFEB'
        : isSteel
          ? '#F2F7FC'
          : '#F4FCFF';
  const ribColor = isFire
    ? '#C9A87C'
    : isElectric
      ? '#C7AE62'
      : isGrass
        ? '#9EC48B'
        : isSteel
          ? '#8295AD'
          : '#9DC6D4';
  const pivotRim = isFire
    ? '#D97B29'
    : isElectric
      ? '#E6B429'
      : isGrass
        ? '#E6B83A'
        : isSteel
          ? '#E69F3E'
          : '#3AB8D6';
  const pivotCore = isFire
    ? '#FFE082'
    : isElectric
      ? '#FFF7B8'
      : isGrass
        ? '#FFF5B8'
        : isSteel
          ? '#FFE6B0'
          : '#B8F6FF';

  const traceTaperedBat = (r0: number, r1: number): void => {
    const sinA = Math.max(-0.98, Math.min(0.98, (r0 - r1) / Math.max(1, reach)));
    const beta = Math.asin(sinA);
    ctx.beginPath();
    // Pivot arc (back half)
    ctx.arc(0, 0, r0, Math.PI * 0.5 - beta, Math.PI * 1.5 + beta);
    // Tip arc (front half)
    ctx.arc(reach, 0, r1, -Math.PI * 0.5 + beta, Math.PI * 0.5 - beta);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(angle);

  // 1. Crisp dark drop-outline casing
  traceTaperedBat(rPivot + 1.6, rTip + 1.6);
  ctx.fillStyle = outlineColor;
  ctx.fill();

  // 2. High-contrast rubber bumper sleeve
  traceTaperedBat(rPivot, rTip);
  ctx.fillStyle = rubberColor;
  ctx.fill();

  // Subtle bright edge highlight on the active upper striking surface of the rubber
  const topSign = side === 'left' ? -1 : 1;
  ctx.strokeStyle = rubberHighlight;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(2, topSign * (rPivot - 1.1));
  ctx.lineTo(reach - 1, topSign * (rTip - 0.9));
  ctx.stroke();

  // 3. Beveled inner metallic-ivory bat blade
  traceTaperedBat(rPivot - 2.1, Math.max(1.8, rTip - 1.9));
  ctx.fillStyle = bladeBase;
  ctx.fill();

  // Upper half specular sheen along the inner blade
  ctx.strokeStyle = bladeBright;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, topSign * (rPivot * 0.34));
  ctx.lineTo(reach - 3, topSign * (rTip * 0.25));
  ctx.stroke();

  // Central structural rib groove
  ctx.strokeStyle = ribColor;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(reach - 5, 0);
  ctx.stroke();

  // 4. Precision metallic pivot bolt cap
  ctx.fillStyle = outlineColor;
  ctx.beginPath();
  ctx.arc(0, 0, rPivot * 0.64, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pivotRim;
  ctx.beginPath();
  ctx.arc(0, 0, rPivot * 0.48, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pivotCore;
  ctx.beginPath();
  ctx.arc(-0.7, -0.7, rPivot * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
