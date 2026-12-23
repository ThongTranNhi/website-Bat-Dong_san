import { useState } from 'react';

/**
 * Biểu đồ cột một chuỗi theo ngày (một màu, không cần chú giải). Hover / focus từng cột hiện giá trị;
 * bảng số liệu nằm ngay dưới để đọc bằng trình đọc màn hình.
 */
export function DailyBarChart({ title, points }: { title: string; points: { date: string; value: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const width = 560;
  const height = 180;
  const pad = { top: 16, right: 8, bottom: 24, left: 36 };
  const max = Math.max(1, ...points.map((point) => point.value));
  const niceMax = max <= 5 ? 5 : Math.ceil(max / 5) * 5;
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const slot = plotW / points.length;
  const barW = Math.max(4, Math.min(24, slot - 4));
  const y = (value: number) => pad.top + plotH - (value / niceMax) * plotH;
  const ticks = [0, niceMax / 2, niceMax];
  const current = active === null ? null : points[active];

  return (
    <figure className="chart">
      <figcaption className="chart-title">{title}</figcaption>
      <div className="chart-wrap">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title}, ${points.length} ngày`} onMouseLeave={() => setActive(null)}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} className="chart-grid" />
              <text x={pad.left - 6} y={y(tick) + 4} textAnchor="end" className="chart-axis">
                {Math.round(tick)}
              </text>
            </g>
          ))}
          {points.map((point, index) => {
            const x = pad.left + index * slot + (slot - barW) / 2;
            const top = y(point.value);
            const h = pad.top + plotH - top;
            return (
              <g
                key={point.date}
                tabIndex={0}
                onMouseEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                aria-label={`${point.date}: ${point.value}`}
              >
                <rect x={pad.left + index * slot} y={pad.top} width={slot} height={plotH} fill="transparent" />
                {point.value > 0 ? (
                  <path
                    d={`M${x},${top + h} V${top + Math.min(4, h)} Q${x},${top} ${x + Math.min(4, barW / 2)},${top} H${x + barW - Math.min(4, barW / 2)} Q${x + barW},${top} ${x + barW},${top + Math.min(4, h)} V${top + h} Z`}
                    className={active === index ? 'chart-bar chart-bar-active' : 'chart-bar'}
                  />
                ) : null}
                {index % Math.ceil(points.length / 7) === 0 || index === points.length - 1 ? (
                  <text x={pad.left + index * slot + slot / 2} y={height - 6} textAnchor="middle" className="chart-axis">
                    {point.date.slice(8, 10)}/{point.date.slice(5, 7)}
                  </text>
                ) : null}
              </g>
            );
          })}
          <line x1={pad.left} x2={width - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} className="chart-baseline" />
        </svg>
        {current ? (
          <div className="chart-tooltip" style={{ left: `${((pad.left + (active ?? 0) * slot + slot / 2) / width) * 100}%` }}>
            <strong>{current.value}</strong> · {current.date.slice(8, 10)}/{current.date.slice(5, 7)}
          </div>
        ) : null}
      </div>
      <details className="chart-table">
        <summary>Xem bảng số liệu</summary>
        <table className="table table-compact">
          <thead>
            <tr>
              <th>Ngày</th>
              <th className="num">Số lượng</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.date}>
                <td>{point.date}</td>
                <td className="num">{point.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Thanh ngang theo nhóm (một màu, có nhãn và số trực tiếp). */
export function StatusBars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <ul className="status-bars">
      {rows.map((row) => (
        <li key={row.label}>
          <span className="status-bars-label">{row.label}</span>
          <span className="status-bars-track">
            <span className="status-bars-fill" style={{ width: `${(row.value / max) * 100}%` }} />
          </span>
          <span className="status-bars-value">{row.value}</span>
        </li>
      ))}
    </ul>
  );
}
