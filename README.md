# dreeve.app

## Run it locally

You need Node.js 22.23.4 or newer.

```shell
npm install
npm run dev
```

## Add a city

Add a line to `public/places.geojson`:

```json
{"type": "Feature", "geometry": {"type": "Point", "coordinates": [16.37, 48.21]}, "properties": {"id": "vienna-austria", "city": "Vienna", "country": "Austria", "count": 2}}
```

- `coordinates` is longitude first, then latitude.
- `id` must be unique. It is also the link to the city: `/map#vienna-austria`.
- `count` is the number of people using Dreeve in the city.

For a new country, also add it to `src/data/countries.json` and put its flag from [circle-flags](https://github.com/HatScripts/circle-flags) in `public/assets/flags/`. The build fails when either is missing.
