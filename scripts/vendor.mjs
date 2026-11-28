import { cp, mkdir } from 'node:fs/promises';
await mkdir('public/vendor/three', { recursive: true });
await cp('node_modules/three/build', 'public/vendor/three/build', { recursive: true });
await cp('node_modules/three/examples/jsm', 'public/vendor/three/addons', { recursive: true });
await cp('node_modules/three/LICENSE', 'public/vendor/three/LICENSE');
