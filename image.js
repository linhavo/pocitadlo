// Draws the results of a game as a PNG picture. The colors are fixed, because the picture leaves the app and its dark mode.

const WIDTH = 1080;
const MARGIN = 72;
const HEADER = 250;
const ROW = 120;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// rows: { place, name, total, color, leads } from the winner down, with texts ready to draw. color is a CSS color or undefined.
export function resultsImage(title, subtitle, rows) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEADER + rows.length * ROW + MARGIN;
  const pen = canvas.getContext('2d');
  const write = (text, x, y, { size = 52, bold = false, color = '#141a16', align = 'left', room = WIDTH - 2 * MARGIN } = {}) => {
    pen.font = `${bold ? 700 : 400} ${size}px ${FONT}`;
    pen.fillStyle = color;
    pen.textAlign = align;
    pen.fillText(text, x, y, room);
  };

  pen.fillStyle = '#f3f5f1';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.textBaseline = 'middle';
  write(title, MARGIN, 104, { size: 72, bold: true });
  write(subtitle, MARGIN, 180, { size: 40, color: '#5d6860' });

  rows.forEach(({ place, name, total, color, leads }, i) => {
    const top = HEADER + i * ROW;
    const middle = top + ROW / 2;
    pen.fillStyle = '#dbe1d9';
    pen.fillRect(MARGIN, top, WIDTH - 2 * MARGIN, 2);
    write(place, MARGIN, middle, { color: '#5d6860' });
    if (color) drawDot(pen, MARGIN + 126, middle, color);
    write(name, MARGIN + 176, middle, { bold: leads, room: 540 });
    write(total, WIDTH - MARGIN, middle, { size: 64, bold: true, color: leads ? '#17694a' : '#141a16', align: 'right', room: 200 });
  });
  return new Promise((done, fail) => {
    canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('The picture could not be created'))), 'image/png');
  });
}

function drawDot(pen, x, y, color) {
  pen.beginPath();
  pen.arc(x, y, 22, 0, 2 * Math.PI);
  pen.fillStyle = color;
  pen.fill();
  pen.lineWidth = 2;
  pen.strokeStyle = '#5d6860';
  pen.stroke();
}
