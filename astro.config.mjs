import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
    site: 'https://dreeve.app',
    trailingSlash: 'never',
    compressHTML: false,
    build: {
        format: 'file',
    },
    vite: {
        plugins: [tailwindcss()],
    },
});
