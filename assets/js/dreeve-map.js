class DreeveMap {
    static MAPLIBRE_URL = 'https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl';
    static STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
    static ORANGE = '#F26822';
    static CLUSTER_MAX_ZOOM = 12;
    static DEEP_LINK_ZOOM = 9;

    constructor(container, {
        dataUrl = 'places.geojson',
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
            center: [10, 30],
            zoom: 1.2,
            interactive: !this.preview,
        });
        if (!this.preview) {
            this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
            document.addEventListener('keydown', (event) => {
                if (event.key === 'Escape') this.closePopups();
            });
        }
        this.map.on('style.load', () => this.map.setProjection({ type: 'globe' }));
        this.map.on('load', () => {
            this.container.querySelector('.dreeve-map-placeholder')?.remove();
            this.addPlaces(data);
            if (this.deepLinks) this.initDeepLinks();
        });
    }

    addPlaces(data) {
        this.map.addSource('places', {
            type: 'geojson',
            data,
            cluster: true,
            clusterRadius: 50,
            clusterMaxZoom: DreeveMap.CLUSTER_MAX_ZOOM,
            clusterProperties: { total: ['+', ['get', 'count']] },
        });
        this.map.addLayer({
            id: 'place-clusters',
            type: 'circle',
            source: 'places',
            filter: ['has', 'point_count'],
            paint: {
                'circle-color': DreeveMap.ORANGE,
                'circle-radius': ['step', ['get', 'total'], 16, 10, 20, 50, 26],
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
                'text-field': ['to-string', ['get', 'total']],
                'text-font': ['Noto Sans Bold'],
                'text-size': 13,
                'text-allow-overlap': true,
            },
            paint: { 'text-color': '#ffffff' },
        });

        if (!this.preview) {
            this.map.on('click', 'place-clusters', async (event) => {
                const [cluster] = event.features;
                const zoom = await this.map.getSource('places').getClusterExpansionZoom(cluster.properties.cluster_id);
                this.map.easeTo({ center: cluster.geometry.coordinates, zoom });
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
            // The marker already toggles its popup on keypress; the button's own click would close it again.
            for (const type of ['keypress', 'keyup']) {
                pin.addEventListener(type, (event) => event.preventDefault());
            }
        }
        pin.className = 'dreeve-pin';
        const badge = document.createElement('span');
        badge.textContent = count;
        pin.appendChild(badge);
        pin.setAttribute('aria-label', `${city}, ${country}: ${this.peopleLabel(count)}`);

        const marker = new maplibregl.Marker({ element: pin }).setLngLat(feature.geometry.coordinates);
        if (!this.preview) marker.setPopup(this.createPopup(feature));

        return marker;
    }

    peopleLabel(count) {
        return count === 1 ? '1 person' : `${count} people`;
    }

    createPopup(feature) {
        const { id, city, country } = feature.properties;
        const content = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = city;
        const region = document.createElement('span');
        region.textContent = country;
        content.append(title, region);

        const popup = new maplibregl.Popup({ offset: 24, maxWidth: 'none', closeButton: false, className: 'dreeve-popup' })
            .setDOMContent(content);
        popup.on('open', () => {
            requestAnimationFrame(() => this.panPopupIntoView(popup));
            if (this.deepLinks) history.replaceState(null, '', `#${encodeURIComponent(id)}`);
        });
        popup.on('close', () => {
            if (this.deepLinks && this.hashId() === id) {
                history.replaceState(null, '', window.location.pathname + window.location.search);
            }
        });

        return popup;
    }

    closePopups() {
        for (const marker of this.markers.values()) {
            if (marker.getPopup().isOpen()) marker.togglePopup();
        }
    }

    panPopupIntoView(popup, padding = 16) {
        const element = popup.getElement();
        if (!element) return;

        const box = element.getBoundingClientRect();
        const bounds = this.container.getBoundingClientRect();
        const overflow = (start, end, min, max) => {
            if (start < min + padding) return start - min - padding;
            if (end > max - padding) return end - max + padding;
            return 0;
        };
        const dx = overflow(box.left, box.right, bounds.left, bounds.right);
        const dy = overflow(box.top, box.bottom, bounds.top, bounds.bottom);
        if (dx || dy) this.map.panBy([dx, dy]);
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

        // Try a regional zoom first; if the place is still inside a cluster there,
        // go past clusterMaxZoom where every place has its own marker.
        for (const zoom of [DreeveMap.DEEP_LINK_ZOOM, DreeveMap.CLUSTER_MAX_ZOOM + 1]) {
            await this.flyTo(feature.geometry.coordinates, Math.max(zoom, this.map.getZoom()));
            if (this.shown.has(id)) break;
        }

        const marker = this.markers.get(id);
        if (this.shown.has(id) && !marker.getPopup().isOpen()) marker.togglePopup();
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
