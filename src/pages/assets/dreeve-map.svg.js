import { readFileSync } from 'node:fs';
import land from '../../data/world-land.svg?raw';

const DOT_RADIUS = 8;

// The Natural Earth projection, scaled and moved to match the land in src/data/world-land.svg.
const SCALE = 214.61511747490917;
const CENTER = [600, 323.5240283071948];

function project([longitude, latitude]) {
    const lambda = longitude * Math.PI / 180;
    const phi = latitude * Math.PI / 180;
    const phi2 = phi * phi;
    const phi4 = phi2 * phi2;
    const x = lambda * (0.8707 - 0.131979 * phi2 + phi4 * (-0.013791 + phi4 * (0.003971 * phi2 - 0.001529 * phi4)));
    const y = phi * (1.007226 + phi2 * (0.015085 + phi4 * (-0.044475 + 0.028874 * phi2 - 0.005916 * phi4)));

    return [CENTER[0] + SCALE * x, CENTER[1] - SCALE * y];
}

export function GET() {
    // Relative to the project root, like in src/lib/reach.js.
    const dots = JSON.parse(readFileSync('public/places.geojson', 'utf8')).features.map(({ geometry }) => {
        const [x, y] = project(geometry.coordinates);
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${DOT_RADIUS}"/>`;
    });

    const svg = land.trim().replace(
        '</svg>',
        `<g fill="#F26822" stroke="#fff" stroke-width="2">${dots.join('')}</g></svg>`,
    );

    return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
}
