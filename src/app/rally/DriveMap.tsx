import { spine, streets } from './city';
import { places } from './streetscape';
import type { Driver } from './race';

const network = streets.map((s) => 'M' + s.x + ' ' + s.z + 'L' + s.endX + ' ' + s.endZ).join('');
const route = spine.map((p) => p.join(',')).join(' ');
const [fx, fz] = spine.at(-1)!;

export function streetHint(p: Driver) {
  if (Math.hypot(p.x - fx, p.z - fz) < 32) return 'Nakiwogo · Ferry landing';
  if (Math.hypot(p.x, p.z) < 46) return 'Kitooro · Follow gold to the ferry';
  if (p.street?.main && p.d >= 46 && p.d < 67 && Math.cos(p.yaw + p.street.heading) > 0)
    return 'Right · Nyondo Rd for market';
  const nearby = places.find(
    (place) => Math.hypot(place.x - p.x, place.z - p.z) < (place.id === 3952573393 ? 58 : 30),
  );
  if (nearby) return nearby.name;
  if (!p.street || Math.abs(p.lane) > p.street.width / 2 + 2) return 'Off road · R to recover';
  if (
    p.street.main &&
    p.street.id === 48598670 &&
    p.d > 3020 &&
    Math.cos(p.yaw + p.street.heading) > 0
  )
    return 'Slow · Left for Nakiwogo ferry';
  return p.street.name || 'Local street';
}

export function DriveMap({ player: p }: { player: Driver }) {
  return (
    <div className="rr-drive-map">
      <svg
        viewBox="-125 -135 250 250"
        role="img"
        aria-label="Street map. Gold marks Kiwafu Road to Nakiwogo ferry."
      >
        <g transform={`rotate(${180 - (p.yaw * 180) / Math.PI}) translate(${-p.x} ${-p.z})`}>
          <path d={network} stroke="#90aba3" strokeWidth="6" fill="none" strokeLinecap="round" />
          <polyline
            points={route}
            fill="none"
            stroke="#ffba40"
            strokeWidth="8"
            strokeLinejoin="round"
          />
          {places.slice(0, 3).map(({ id, x, z, name }) => (
            <g key={id} transform={`translate(${x} ${z}) rotate(${(p.yaw * 180) / Math.PI - 180})`}>
              <circle r="16" fill="#15473f" stroke="#fff3d6" strokeWidth="2" />
              <text y="7" fontSize="20" textAnchor="middle" fill="white">
                {name.split(' ').at(-1) === 'PARK' ? 'T' : name.startsWith('JK') ? 'JK' : 'M'}
              </text>
            </g>
          ))}
          <circle r="8" fill="white" />
          <circle cx={fx} cy={fz} r="10" fill="#60deee" />
        </g>
        <path d="M0 -19L13 13L0 8L-13 13Z" fill="white" stroke="#0d2220" strokeWidth="3" />
      </svg>
      <span>© OpenStreetMap contributors</span>
    </div>
  );
}
