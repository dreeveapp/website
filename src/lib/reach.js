import { existsSync, readFileSync } from 'node:fs';
import countries from '../data/countries.json';

// Paths are relative to the project root: bundling moves this module.
export function getReach() {
    // places.geojson is edited by hand, it is not generated.
    const cities = JSON.parse(readFileSync('public/places.geojson', 'utf8'))
        .features.map((feature) => feature.properties);
    const names = [...new Set(cities.map(({ country }) => country))].sort();
    const missing = names.filter((name) => !countries[name]);
    if (missing.length > 0) {
        throw new Error(`Add these countries from public/places.geojson to src/data/countries.json: ${missing.join(', ')}`);
    }
    // Flags come from https://github.com/HatScripts/circle-flags
    const flagless = names.filter((name) => !existsSync(`public/assets/flags/${countries[name].code}.svg`));
    if (flagless.length > 0) {
        throw new Error(`Add an SVG flag to public/assets/flags for: ${flagless.join(', ')}`);
    }

    return {
        cityCount: cities.length,
        countryCount: names.length,
        countries: names.map((name) => ({ name, code: countries[name].code })),
        continentCount: new Set(names.map((name) => countries[name].continent)).size,
    };
}
