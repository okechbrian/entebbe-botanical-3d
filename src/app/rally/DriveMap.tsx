import { GARDEN_GATE, eastSpine, gardenBoundary, osmPois, spine, streets } from './city';
import { activeDispatchTarget, type DispatchState } from './missions';
import { places } from './streetscape';
import type { Driver } from './race';

const townNetwork = streets
  .filter((s) => !s.garden)
  .map((s) => 'M' + s.x + ' ' + s.z + 'L' + s.endX + ' ' + s.endZ)
  .join('');
const gardenNetwork = streets
  .filter((s) => s.garden)
  .map((s) => 'M' + s.x + ' ' + s.z + 'L' + s.endX + ' ' + s.endZ)
  .join('');
const gardenPoly = gardenBoundary.map((p) => p.join(',')).join(' ');
const route = spine.map((p) => p.join(',')).join(' ');
const eastRoute = eastSpine.map((p) => p.join(',')).join(' ');
const [fx, fz] = spine.at(-1)!;
const allLandmarks = [...places, ...osmPois];
const victoriaMall = osmPois.find((p) => p.name.includes('VICTORIA MALL'));

export function streetHint(p: Driver) {
  if (Math.hypot(p.x - fx, p.z - fz) < 32) return 'Nakiwogo · Ferry landing';
  if (p.street?.garden) {
    if (Math.hypot(p.x - GARDEN_GATE.x, p.z - GARDEN_GATE.z) < 65)
      return 'Botanical Gardens Gate · Exit onto Berkeley Rd';
    return 'Entebbe Botanical Gardens · Free Drive';
  }
  if (Math.hypot(p.x - GARDEN_GATE.x, p.z - GARDEN_GATE.z) < 30)
    return 'Entebbe Botanical Gardens · Berkeley Rd Gate';
  if (Math.hypot(p.x, p.z) < 46) return 'Kitooro · Follow gold to the ferry';
  if (p.street?.main && p.d >= 46 && p.d < 67 && Math.cos(p.yaw + p.street.heading) > 0)
    return 'Right · Nyondo Rd for market';
  const nearby = allLandmarks.find(
    (place) => Math.hypot(place.x - p.x, place.z - p.z) < (place.id === 3952573393 ? 58 : 34),
  );
  if (nearby) {
    return p.street?.name ? `${p.street.name} · ${nearby.name}` : nearby.name;
  }
  if (!p.street || Math.abs(p.lane) > p.street.width / 2 + 2) return 'Off road · R to recover';
  if (
    p.street.main &&
    p.street.id === 48598670 &&
    p.d > 3020 &&
    Math.cos(p.yaw + p.street.heading) > 0
  )
    return 'Slow · Left for Nakiwogo ferry';
  return p.street.name || 'Entebbe street';
}

export function DriveMap({ player: p, dispatch }: { player: Driver; dispatch?: DispatchState }) {
  const target = dispatch ? activeDispatchTarget(dispatch) : null;
  return (
    <div className="rr-drive-map">
      <svg
        viewBox="-150 -160 300 300"
        role="img"
        aria-label="Street map. Green shows Entebbe Botanical Gardens connected at true scale along Berkeley Road, Victoria Mall, Entebbe Town, Kitooro, and Nakiwogo ferry."
      >
        <g transform={`rotate(${180 - (p.yaw * 180) / Math.PI}) translate(${-p.x} ${-p.z})`}>
          <polygon points={gardenPoly} fill="#16462e" fillOpacity="0.65" stroke="#3c9160" strokeWidth="5" />
          <path d={gardenNetwork} stroke="#d98b5f" strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d={townNetwork} stroke="#90aba3" strokeWidth="6" fill="none" strokeLinecap="round" />
          {eastRoute && (
            <polyline
              points={eastRoute}
              fill="none"
              stroke="#ffd066"
              strokeWidth="8"
              strokeLinejoin="round"
            />
          )}
          <polyline
            points={route}
            fill="none"
            stroke="#ffba40"
            strokeWidth="8"
            strokeLinejoin="round"
          />
          {places.slice(0, 3).map(({ id, x, z, name }) => (
            <g key={id} transform={`translate(${x} ${z}) rotate(${(p.yaw * 180) / Math.PI - 180})`}>
              <circle r="18" fill="#15473f" stroke="#fff3d6" strokeWidth="2.5" />
              <text y="7" fontSize="20" textAnchor="middle" fill="white">
                {name.split(' ').at(-1) === 'PARK' ? 'T' : name.startsWith('JK') ? 'JK' : 'M'}
              </text>
            </g>
          ))}
          {victoriaMall && (
            <g
              transform={`translate(${victoriaMall.x} ${victoriaMall.z}) rotate(${(p.yaw * 180) / Math.PI - 180})`}
            >
              <circle r="18" fill="#1b3e75" stroke="#fff3d6" strokeWidth="2.5" />
              <text y="7" fontSize="18" textAnchor="middle" fill="white">
                VM
              </text>
            </g>
          )}
          <g
            transform={`translate(${GARDEN_GATE.x} ${GARDEN_GATE.z}) rotate(${(p.yaw * 180) / Math.PI - 180})`}
          >
            <circle r="18" fill="#1b6b3e" stroke="#fff3d6" strokeWidth="2.5" />
            <text y="7" fontSize="18" textAnchor="middle" fill="white">
              BG
            </text>
          </g>
          <circle r="8" fill="white" />
          <circle cx={fx} cy={fz} r="10" fill="#60deee" />
          {target && (
            <>
              <line
                x1={p.x}
                y1={p.z}
                x2={target.x}
                y2={target.z}
                stroke={target.stage === 'pickup' ? '#38bdf8' : '#4ade80'}
                strokeWidth="5"
                strokeDasharray="10 8"
                strokeOpacity="0.85"
              />
              <g
                transform={`translate(${target.x} ${target.z}) rotate(${(p.yaw * 180) / Math.PI - 180})`}
              >
                <circle
                  r="22"
                  fill={target.stage === 'pickup' ? '#0284c7' : '#16a34a'}
                  stroke="#fef08a"
                  strokeWidth="4"
                />
                <text y="7" fontSize="18" fontWeight="bold" textAnchor="middle" fill="white">
                  {target.stage === 'pickup' ? 'P' : '★'}
                </text>
              </g>
            </>
          )}
        </g>
        <path d="M0 -19L13 13L0 8L-13 13Z" fill="white" stroke="#0d2220" strokeWidth="3" />
      </svg>
      <span>© OpenStreetMap contributors</span>
    </div>
  );
}
