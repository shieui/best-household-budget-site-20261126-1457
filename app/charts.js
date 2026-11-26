// HomeLedger charts: small SVG charts drawn from the household's own
// numbers — no library, no images, no network.
import { CATEGORY_COLORS } from './data.js';
import { money } from './store.js';

function svgOpen(width, height, label) {
  return `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}">`;
}

// Horizontal bars: one row per category, amount at the end of the bar.
export function barChart(rows, maxLabel = 110) {
  const width = 640;
  const rowHeight = 34;
  const height = Math.max(60, rows.length * rowHeight + 16);
  const max = Math.max(...rows.map((r) => r.amount), 1);
  let out = svgOpen(width, height, 'Spending by category, horizontal bar chart');
  rows.forEach((row, i) => {
    const y = 14 + i * rowHeight;
    const barWidth = Math.max(4, ((width - maxLabel - 110) * row.amount) / max);
    const color = CATEGORY_COLORS[row.category] ?? '#57534e';
    out += `<text x="0" y="${y + 12}" font-size="13" fill="#1c1917">${row.category}</text>`;
    out += `<rect x="${maxLabel}" y="${y}" width="${barWidth}" height="18" rx="4" fill="${color}"/>`;
    out += `<text x="${maxLabel + barWidth + 8}" y="${y + 13}" font-size="13" fill="#57534e">${money(row.amount)}</text>`;
  });
  return out + '</svg>';
}

// Donut: shares of one month's spending, with a total in the middle.
export function donutChart(rows) {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 96;
  const inner = 62;
  const total = rows.reduce((sum, r) => sum + r.amount, 0);
  let out = svgOpen(size, size, 'Spending by category, donut chart');
  if (total <= 0) {
    return out + `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="#e7e5e4"/>`
      + `<text x="${cx}" y="${cy}" text-anchor="middle" font-size="15" fill="#78716c">No spending yet</text></svg>`;
  }
  let angle = -Math.PI / 2;
  for (const row of rows) {
    const sweep = (row.amount / total) * Math.PI * 2;
    const large = sweep > Math.PI ? 1 : 0;
    const x1 = cx + radius * Math.cos(angle);
    const y1 = cy + radius * Math.sin(angle);
    const x2 = cx + radius * Math.cos(angle + sweep);
    const y2 = cy + radius * Math.sin(angle + sweep);
    const ix1 = cx + inner * Math.cos(angle + sweep);
    const iy1 = cy + inner * Math.sin(angle + sweep);
    const ix2 = cx + inner * Math.cos(angle);
    const iy2 = cy + inner * Math.sin(angle);
    const color = CATEGORY_COLORS[row.category] ?? '#57534e';
    out += `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius} ${radius} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} `
      + `L ${ix1.toFixed(1)} ${iy1.toFixed(1)} A ${inner} ${inner} 0 ${large} 0 ${ix2.toFixed(1)} ${iy2.toFixed(1)} Z" fill="${color}"/>`;
    angle += sweep;
  }
  out += `<text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="13" fill="#78716c">Total spent</text>`;
  out += `<text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="19" font-weight="700" fill="#1c1917">${money(total)}</text>`;
  return out + '</svg>';
}

// Grouped vertical bars: income vs spending across months.
export function monthlyBars(months) {
  const width = 640;
  const height = 280;
  const padLeft = 58;
  const padBottom = 30;
  const padTop = 14;
  const max = Math.max(...months.flatMap((m) => [m.income, m.spending]), 1);
  const plotHeight = height - padTop - padBottom;
  const slot = (width - padLeft - 10) / months.length;
  const barWidth = Math.min(26, slot / 3);
  let out = svgOpen(width, height, 'Income versus spending by month, bar chart');
  for (let g = 0; g <= 4; g += 1) {
    const value = (max * g) / 4;
    const y = padTop + plotHeight - (plotHeight * g) / 4;
    out += `<line x1="${padLeft}" y1="${y}" x2="${width - 10}" y2="${y}" stroke="#e7e5e4"/>`;
    out += `<text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" font-size="12" fill="#78716c">${money(value).replace('.00', '')}</text>`;
  }
  months.forEach((m, i) => {
    const x = padLeft + i * slot + slot / 2;
    const incomeHeight = (plotHeight * m.income) / max;
    const spendHeight = (plotHeight * m.spending) / max;
    out += `<rect x="${x - barWidth - 2}" y="${padTop + plotHeight - incomeHeight}" width="${barWidth}" height="${incomeHeight}" rx="3" fill="#166534"/>`;
    out += `<rect x="${x + 2}" y="${padTop + plotHeight - spendHeight}" width="${barWidth}" height="${spendHeight}" rx="3" fill="#d97706"/>`;
    out += `<text x="${x}" y="${height - 10}" text-anchor="middle" font-size="12" fill="#57534e">${m.label}</text>`;
  });
  return out + '</svg>';
}
