import type { HandPoint } from '../../core/contracts';

const BONES: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17],
];

/** Draws tracked hands, mirrored to match the mirrored camera picture. Points are 0..1 of the frame. */
export function drawHands(canvas: HTMLCanvasElement, hands: readonly (readonly HandPoint[])[]): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const w = canvas.width;
  const h = canvas.height;
  g.clearRect(0, 0, w, h);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const hand of hands) {
    for (const [color, width] of [['#15101F', w / 70], ['#F59A5B', w / 140]] as const) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      for (const chain of BONES) {
        chain.forEach((index, i) => {
          const p = hand[index];
          if (!p) return;
          if (i === 0) g.moveTo((1 - p.x) * w, p.y * h);
          else g.lineTo((1 - p.x) * w, p.y * h);
        });
      }
      g.stroke();
    }
    g.fillStyle = '#F6EBD3';
    for (const p of hand) {
      g.beginPath();
      g.arc((1 - p.x) * w, p.y * h, w / 130, 0, Math.PI * 2);
      g.fill();
    }
  }
}
