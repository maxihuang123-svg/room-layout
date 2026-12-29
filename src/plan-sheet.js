import { fixtures, kinds, landmarks } from './room.js';

export function inventory(items) {
  const seats = items.filter(({ type }) => type === 'chair' || type === 'small').length;
  const tables = items.length - seats;
  return `${seats} ${seats === 1 ? 'seat' : 'seats'} · ${tables} ${tables === 1 ? 'table' : 'tables'}`;
}

// Input is always the planner's validated furniture. The screen wall faces up.
// 50 SVG units per metre. Positive yaw in Three.js is counterclockwise here.
export function planSheet(items, preview = false) {
  const rect = ({ x, z, rotation = 0, type, ...fixed }) => {
    const { width, depth } = type ? kinds[type] : fixed;
    const w = width * 50, d = depth * 50;
    const seat = type === 'chair' || type === 'small';
    const fill = !type ? '#a4aaa2' : seat ? '#527866' : '#e5b983';
    return `<g transform="translate(${x * 50} ${z * 50}) rotate(${-rotation})">
      <rect x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" rx="${seat ? 7 : 2}" fill="${fill}" stroke="#33463b" stroke-width="1.5"/>
      ${type === 'small' ? '<path d="M-7 8h14" stroke="white" stroke-width="3"/>' : ''}
    </g>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="${preview ? 674 : 836}" viewBox="0 ${preview ? '72 720 674' : '0 720 836'}" role="img" aria-label="Studio 12 floor plan, ${inventory(items)}">
    <rect width="720" height="836" fill="#fafaf6"/>
    <g fill="#253b2d" font-family="system-ui, sans-serif">
      <g${preview ? ' display="none"' : ''}>
      <text x="60" y="61" font-size="32" font-weight="700">Studio 12</text>
      <text x="660" y="60" text-anchor="end" font-size="24">${inventory(items)}</text>
      </g>
      <g transform="translate(360 410)">
        <defs><pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M0 50V0H50" stroke="#d6dbd3" stroke-width="2" fill="none"/></pattern></defs>
        <rect x="-300" y="-300" width="600" height="600" fill="url(#grid)" stroke="#34493c" stroke-width="5"/>
        <path d="M${landmarks.glazedDoors * 50 - 40.5} -300h81 M-300 ${landmarks.entryDoors * 50 - 43.25}v86.5 M300 ${landmarks.sideDoors * 50 - 38.75}v77.5" stroke="#fafaf6" stroke-width="7"/>
        <text x="20" y="-314" text-anchor="middle" font-size="18" letter-spacing="3">SCREEN</text>
        <text transform="translate(-315 -40) rotate(-90)" text-anchor="middle" font-size="18" letter-spacing="3">ENTRY</text>
        ${fixtures.map(rect).join('')}
        ${items.map(rect).join('')}
      </g>
      <g${preview ? ' display="none"' : ''}>
      <g font-size="20" transform="translate(60 756)">
        <rect width="18" height="18" rx="5" y="-15" fill="#527866"/><text x="27">Seats</text>
        <rect width="26" height="18" rx="2" x="117" y="-15" fill="#e5b983"/><text x="152">Tables</text>
        <rect width="18" height="18" x="249" y="-15" fill="#a4aaa2"/><text x="276">Fixed</text>
        <text x="600" text-anchor="end">12 × 12 m · 1 m grid</text>
      </g>
      <text x="60" y="798" font-size="17" fill="#566057">Room Layout · Illustrative plan. Verify dimensions on site.</text>
      </g>
    </g>
  </svg>`;
}
