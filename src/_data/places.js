const fs = require("node:fs");
const path = require("node:path");

// places.geojson in the root is edited by hand, it is not generated.
module.exports = () => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "places.geojson"), "utf8"))
    .features.map((feature) => feature.properties);
