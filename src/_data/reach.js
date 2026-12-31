const countries = require("./countries.json");
const places = require("./places.js");

module.exports = () => {
    const cities = places();
    const names = [...new Set(cities.map(({ country }) => country))].sort();
    const missing = names.filter((name) => !countries[name]);
    if (missing.length > 0) {
        throw new Error(`Add these countries from places.geojson to src/_data/countries.json: ${missing.join(", ")}`);
    }

    return {
        cityCount: cities.length,
        countryCount: names.length,
        continentCount: new Set(names.map((name) => countries[name].continent)).size,
    };
};
