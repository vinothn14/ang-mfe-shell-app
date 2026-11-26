import { initFederation } from '@angular-architects/native-federation';

const isLocal =
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1';

const manifestUrl = isLocal
  ? '/federation.manifest.json'
  : '/federation.manifest.prod.json';

initFederation(manifestUrl, {
  hostRemoteEntry: { url: './remoteEntry.json' },
})
  .catch((err) => console.error(err))
  .then((_) => import('./bootstrap'))
  .catch((err) => console.error(err));
