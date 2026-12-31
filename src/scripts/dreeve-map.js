class DreeveMap {
    static MAPLIBRE_URL = 'https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl';
    static STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
    static ORANGE = '#F26822';
    static WORLD_CENTER = [-35, 35];
    static WORLD_MIN_ZOOM = 1.2;
    static CLUSTER_MAX_ZOOM = 12;
    static DEEP_LINK_ZOOM = 9;
    static COUNTRY_MAX_ZOOM = 5;

    constructor(container, {
        dataUrl = '/places.geojson',
        mapUrl = '/map',
        preview = false,
        lazy = false,
        deepLinks = false,
    } = {}) {
        this.container = container;
        this.dataUrl = dataUrl;
        this.mapUrl = mapUrl;
        this.preview = preview;
        this.deepLinks = deepLinks;
        this.features = new Map();
        this.markers = new Map();
        this.shown = new Set();

        if (preview) {
            container.addEventListener('click', (event) => {
                if (event.target.closest('a, .maplibregl-ctrl')) return;
                window.location.href = mapUrl;
            });
        }
        lazy ? this.observeViewport() : this.load();
    }

    observeViewport() {
        const observer = new IntersectionObserver((entries) => {
            if (!entries.some((entry) => entry.isIntersecting)) return;
            observer.disconnect();
            this.load();
        }, { rootMargin: '400px 0px' });
        observer.observe(this.container);
    }

    load() {
        Promise.all([this.loadLibrary(), this.loadData()])
            .then(([, data]) => this.init(data))
            .catch(() => {
                this.container.querySelector('.dreeve-map-placeholder').textContent = 'The map could not be loaded.';
            });
    }

    loadLibrary() {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = `${DreeveMap.MAPLIBRE_URL}.css`;
        document.head.appendChild(css);

        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = `${DreeveMap.MAPLIBRE_URL}.js`;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    async loadData() {
        const response = await fetch(this.dataUrl);
        if (!response.ok) throw new Error(`Could not load ${this.dataUrl}`);
        return response.json();
    }

    init(data) {
        for (const feature of data.features) {
            this.features.set(feature.properties.id, feature);
        }

        this.map = new maplibregl.Map({
            container: this.container,
            style: DreeveMap.STYLE_URL,
            ...this.worldView(),
            interactive: !this.preview,
        });
        if (!this.preview) {
            this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
            this.map.addControl(this.createResetControl());
        }
        this.map.on('style.load', () => this.map.setProjection({ type: 'globe' }));
        this.map.on('load', () => {
            this.container.querySelector('.dreeve-map-placeholder')?.remove();
            this.addPlaces(data);
            if (!this.preview) this.initCountryButtons();
            if (this.deepLinks) this.initDeepLinks();
        });
    }

    createResetControl() {
        const group = document.createElement('div');
        group.className = 'maplibregl-ctrl maplibregl-ctrl-group';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'dreeve-map-reset';
        button.title = 'Reset to world view';
        button.setAttribute('aria-label', button.title);
        button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/></svg>';
        button.addEventListener('click', () => this.resetView());
        group.appendChild(button);

        return { onAdd: () => group, onRemove: () => group.remove() };
    }

    worldView() {
        // At zoom 1.2 the globe is about 360px wide; let it fill 80% of larger screens.
        const size = Math.min(this.container.clientWidth, this.container.clientHeight) * 0.8;

        return {
            center: DreeveMap.WORLD_CENTER,
            zoom: DreeveMap.WORLD_MIN_ZOOM + Math.max(0, Math.log2(size / 360)),
        };
    }

    resetView() {
        this.openingId = null;
        this.map.flyTo({ ...this.worldView(), bearing: 0, pitch: 0, essential: true });
    }

    addPlaces(data) {
        this.map.addSource('places', {
            type: 'geojson',
            data,
            cluster: true,
            clusterRadius: 50,
            clusterMaxZoom: DreeveMap.CLUSTER_MAX_ZOOM,
        });
        this.map.addLayer({
            id: 'place-clusters',
            type: 'circle',
            source: 'places',
            filter: ['has', 'point_count'],
            paint: {
                'circle-color': DreeveMap.ORANGE,
                'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 26],
                'circle-stroke-width': 3,
                'circle-stroke-color': '#ffffff',
            },
        });
        this.map.addLayer({
            id: 'place-cluster-count',
            type: 'symbol',
            source: 'places',
            filter: ['has', 'point_count'],
            layout: {
                'text-field': ['to-string', ['get', 'point_count']],
                'text-font': ['Noto Sans Bold'],
                'text-size': 13,
                'text-allow-overlap': true,
            },
            paint: { 'text-color': '#ffffff' },
        });

        if (!this.preview) {
            this.map.on('click', 'place-clusters', async (event) => {
                const [cluster] = event.features;
                const expansionZoom = await this.map.getSource('places').getClusterExpansionZoom(cluster.properties.cluster_id);
                // Zoom past the split point: landing exactly on it can leave the cluster whole.
                const zoom = Math.max(expansionZoom, this.map.getZoom()) + 0.5;
                this.map.easeTo({ center: cluster.geometry.coordinates, zoom, essential: true });
            });
            this.map.on('mouseenter', 'place-clusters', () => { this.map.getCanvas().style.cursor = 'pointer'; });
            this.map.on('mouseleave', 'place-clusters', () => { this.map.getCanvas().style.cursor = ''; });
        }
        this.map.on('render', () => this.syncMarkers());
    }

    syncMarkers() {
        if (!this.map.isSourceLoaded('places')) return;

        const visible = new Set();
        for (const feature of this.map.querySourceFeatures('places')) {
            if (feature.properties.cluster) continue;
            const { id } = feature.properties;
            visible.add(id);
            if (this.shown.has(id)) continue;
            if (!this.markers.has(id)) {
                this.markers.set(id, this.createMarker(feature));
            }
            this.markers.get(id).addTo(this.map);
            this.shown.add(id);
        }

        for (const id of this.shown) {
            if (visible.has(id)) continue;
            this.markers.get(id).remove();
            this.shown.delete(id);
        }
    }

    createMarker(feature) {
        const { id, city, country, count } = feature.properties;
        const pin = document.createElement(this.preview ? 'a' : 'button');
        if (this.preview) {
            pin.href = `${this.mapUrl}#${encodeURIComponent(id)}`;
        } else {
            pin.type = 'button';
            pin.addEventListener('click', () => this.openPlace(id));
        }
        pin.className = 'dreeve-pin';
        pin.appendChild(document.createElement('span'));
        pin.setAttribute('aria-label', `${city}, ${country}: ${this.peopleLabel(count)}`);

        return new maplibregl.Marker({ element: pin }).setLngLat(feature.geometry.coordinates);
    }

    peopleLabel(count) {
        return count === 1 ? '1 person' : `${count} people`;
    }

    initCountryButtons() {
        for (const button of document.querySelectorAll('[data-map-country]')) {
            button.addEventListener('click', () => this.showCountry(button.dataset.mapCountry));
        }
    }

    showCountry(country) {
        const bounds = new maplibregl.LngLatBounds();
        for (const { geometry, properties } of this.features.values()) {
            if (properties.country === country) bounds.extend(geometry.coordinates);
        }
        if (bounds.isEmpty()) return;

        this.openingId = null;
        this.map.fitBounds(bounds, { padding: 60, maxZoom: DreeveMap.COUNTRY_MAX_ZOOM, essential: true });
    }

    initDeepLinks() {
        const openFromHash = () => {
            const id = this.hashId();
            if (id) this.openPlace(id);
        };
        openFromHash();
        window.addEventListener('hashchange', openFromHash);
    }

    hashId() {
        return decodeURIComponent(window.location.hash.slice(1));
    }

    async openPlace(id) {
        const feature = this.features.get(id);
        if (!feature) return;

        this.openingId = id;
        // Try a regional zoom first; if the place is still inside a cluster there,
        // go past clusterMaxZoom where every place has its own marker.
        for (const zoom of [DreeveMap.DEEP_LINK_ZOOM, DreeveMap.CLUSTER_MAX_ZOOM + 1]) {
            await this.flyTo(feature.geometry.coordinates, Math.max(zoom, this.map.getZoom()));
            // Stop when another place was opened or the view was reset in the meantime.
            if (this.openingId !== id || this.shown.has(id)) break;
        }
    }

    flyTo(center, zoom) {
        const idle = this.map.once('idle');
        this.map.flyTo({ center, zoom, essential: true });
        return idle;
    }
}

const dreeveMapContainer = document.getElementById('dreeve-map');
if (dreeveMapContainer) {
    const { preview, lazy, deepLinks, mapUrl } = dreeveMapContainer.dataset;
    new DreeveMap(dreeveMapContainer, {
        mapUrl,
        preview: preview !== undefined,
        lazy: lazy !== undefined,
        deepLinks: deepLinks !== undefined,
    });
}
