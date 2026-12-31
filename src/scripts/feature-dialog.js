class FeatureDialog {
    constructor(dialog, {
        triggers = '[data-preview-src]',
        titleTarget = '[data-preview-title-target]',
        descriptionTarget = '[data-preview-description-target]',
        imageTarget = '[data-preview-image-target]',
        linkTarget = '[data-preview-link-target]',
        counterTarget = '[data-preview-counter-target]',
        previousTarget = '[data-previous-preview]',
        nextTarget = '[data-next-preview]',
        closeTarget = '[data-close-preview]',
        loadingSrc = '/assets/feature-loading.svg',
    } = {}) {
        this.dialog = typeof dialog === 'string' ? document.querySelector(dialog) : dialog;
        this.supported = !!this.dialog && typeof this.dialog.showModal === 'function';
        if (!this.supported) return;

        this.titleEl = this.dialog.querySelector(titleTarget);
        this.descriptionEl = this.dialog.querySelector(descriptionTarget);
        this.imageEl = this.dialog.querySelector(imageTarget);
        this.linkEl = this.dialog.querySelector(linkTarget);
        this.counterEl = this.dialog.querySelector(counterTarget);
        this.loadingSrc = loadingSrc;
        this.images = new Map();
        this.index = 0;

        this.triggers = [...document.querySelectorAll(triggers)];
        this.triggers.forEach((trigger, index) => {
            trigger.addEventListener('click', () => this.open(index));
        });

        this.dialog.querySelector(previousTarget).addEventListener('click', () => this.show(this.index - 1));
        this.dialog.querySelector(nextTarget).addEventListener('click', () => this.show(this.index + 1));
        this.dialog.querySelectorAll(closeTarget).forEach((btn) => {
            btn.addEventListener('click', () => this.close());
        });

        this.dialog.addEventListener('click', (e) => {
            if (e.target === this.dialog) this.close();
        });

        document.addEventListener('keydown', (e) => {
            if (!this.dialog.open || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            this.show(this.index + (e.key === 'ArrowLeft' ? -1 : 1));
        });
    }

    open(index) {
        if (!this.supported) return;
        this.dialog.addEventListener('close', () => this.triggers[index].focus(), { once: true });
        this.show(index);
        this.dialog.showModal();
        this.dialog.focus();
    }

    show(index) {
        const count = this.triggers.length;
        this.index = (index + count) % count;

        const trigger = this.triggers[this.index];
        const { previewTitle, previewSrc, previewUrl } = trigger.dataset;

        this.titleEl.textContent = previewTitle;
        this.descriptionEl.textContent = trigger.closest('.feature-item').querySelector('p').textContent;
        this.linkEl.href = previewUrl;
        this.counterEl.textContent = `${this.index + 1} / ${count}`;
        this.showImage(previewSrc, `${previewTitle} preview`);
    }

    showImage(src, alt) {
        const image = this.load(src);
        this.imageEl.alt = alt;
        this.currentSrc = src;

        if (image.complete && image.naturalWidth > 0) {
            this.imageEl.src = src;
            this.loadNeighbours();
            return;
        }

        // Reset to the loading state immediately so the previously
        // opened preview never flashes while the new image downloads.
        this.imageEl.src = this.loadingSrc;
        image.addEventListener('load', () => {
            // Ignore if another preview was opened in the meantime.
            if (this.currentSrc !== src) return;
            this.imageEl.src = src;
            this.loadNeighbours();
        }, { once: true });
    }

    load(src) {
        if (!this.images.has(src)) {
            const image = new Image();
            image.src = src;
            this.images.set(src, image);
        }

        return this.images.get(src);
    }

    loadNeighbours() {
        const count = this.triggers.length;
        [this.index + 1, this.index - 1].forEach((index) => {
            this.load(this.triggers[(index + count) % count].dataset.previewSrc);
        });
    }

    close() {
        if (this.supported) this.dialog.close();
    }
}

new FeatureDialog('#feature-preview');
