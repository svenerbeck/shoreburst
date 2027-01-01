import { defineConfig } from 'vite';
import { api } from './server/api.js';

const apiPlugin = {
  name: 'feuerwerk-api',
  configureServer(server) { server.middlewares.use(api); },
  configurePreviewServer(server) { server.middlewares.use(api); },
};
const net = { host: '127.0.0.1', port: 5275, strictPort: true };

export default defineConfig({
  plugins: [apiPlugin],
  server: { ...net, watch: { ignored: ['**/music-cache/**', '**/blender/**', '**/eigene-raketen.json*', '**/projekte/**'] } },
  preview: net,
});
