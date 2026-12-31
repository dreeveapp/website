const fs = require("node:fs");
const path = require("node:path");
const countries = require("./countries.json");
const places = require("./places.js");

module.exports = () => {
    const cities = places();
    const names = [...new Set(cities.map(({ country }) => country))].sort();
    const missing = names.filter((name) => !countries[name]);
    if (missing.length > 0) {
        throw new Error(`Add these countries from places.geojson to src/_data/countries.json: ${missing.join(", ")}`);
    }
    // Flags come from https://github.com/HatScripts/circle-flags
    const flagless = names.filter((name) => !fs.existsSync(path.join(__dirname, "..", "..", "assets", "flags", `${countries[name].code}.svg`)));
    if (flagless.length > 0) {
        throw new Error(`Add an SVG flag to assets/flags for: ${flagless.join(", ")}`);
    }

    return {
        cityCount: cities.length,
        countryCount: names.length,
        countries: names.map((name) => ({ name, code: countries[name].code })),
        continentCount: new Set(names.map((name) => countries[name].continent)).size,
    };
};
