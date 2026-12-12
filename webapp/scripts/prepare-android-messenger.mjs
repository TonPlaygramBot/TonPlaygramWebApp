import { readFile, writeFile, mkdir, copyFile, realpath, stat } from 'node:fs/promises';
import { join, resolve, dirname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const SOCIAL = '/social-app/';
const HOME = '/social-app/hub';
const HOME_BOOTSTRAP = '<script src="/messenger-start.js"></script>';
const PLUGINS = [
  { pkg: '@capacitor/app', classpath: 'com.capacitorjs.plugins.app.AppPlugin' },
  { pkg: '@capacitor/device', classpath: 'com.capacitorjs.plugins.device.DevicePlugin' },
  { pkg: '@capacitor/preferences', classpath: 'com.capacitorjs.plugins.preferences.PreferencesPlugin' },
  { pkg: '@capacitor/push-notifications', classpath: 'com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin' }
];

function safeSocialAsset(p) {
  return typeof p === 'string' && /^\/(?:social-app|assets)\/[a-zA-Z0-9_./-]+$/.test(p)
    && p.split('/').every(part => part !== '.' && part !== '..')
    && !/(?:game-packs|CityMap-|TiranaStreets-|SnakeAndLadder-|PoolRoyale-)/.test(p);
}

export async function prepareMessenger(dist, output) {
  const source = await realpath(dist);
  const destination = resolve(output);
  if (source === destination || destination.startsWith(source + sep) || source.startsWith(destination + sep)) {
    throw new Error('Use a separate output directory outside the web build.');
  }
  async function local(file) {
    const full = await realpath(join(source, file.slice(1)));
    if (!full.startsWith(source + sep) || !(await stat(full)).isFile()) {
      throw new Error('Unexpected Social asset location: ' + file);
    }
    return full;
  }
  const worker = await readFile(await local(SOCIAL + 'service-worker.js'), 'utf8');
  const matches = worker.match(/const SOCIAL_ASSETS = (\[.*?\]);/s);
  const list = matches && JSON.parse(matches[1]);
  if (!Array.isArray(list) || !list.length || !list.every(safeSocialAsset)
      || !list.includes(SOCIAL + 'index.html') || !list.includes(SOCIAL + 'manifest.webmanifest')) {
    throw new Error('Build and verify the existing Social web app before packaging Messenger.');
  }
  const files = await Promise.all([...new Set(list)].map(async asset => [asset, await local(asset)]));
  const html = await readFile(await local(SOCIAL + 'index.html'), 'utf8');
  if (!/<head(?:\s[^>]*)?>/i.test(html)) throw new Error('Social index is not the generated HTML entry.');

  const pub = join(destination, 'public');
  for (const [asset, file] of files) {
    const target = join(pub, asset.slice(1));
    await mkdir(dirname(target), {recursive: true});
    await copyFile(file, target);
  }
  await writeFile(join(pub, 'index.html'), html.replace(/<head(?:\s[^>]*)?>/i, '$&' + HOME_BOOTSTRAP));
  await writeFile(join(pub, 'messenger-start.js'),
    `if (location.pathname === "/" || location.pathname === "/index.html") history.replaceState(history.state,"",${JSON.stringify(HOME)});`);
  await writeFile(join(destination, 'capacitor.config.json'), JSON.stringify({
    appId: 'com.tonplaygram.messenger',
    appName: 'TonPlayGram Messenger',
    webDir: 'public',
    server: { hostname: 'localhost', androidScheme: 'https' },
    plugins: { PushNotifications: { presentationOptions: ['sound', 'alert'] } }
  }, null, 2) + '\n');
  await writeFile(join(destination, 'capacitor.plugins.json'), JSON.stringify(PLUGINS, null, 2) + '\n');
  return files.length;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [dist, output] = process.argv.slice(2);
  if (!dist || !output) throw new Error('Usage: prepare-android-messenger.mjs DIST MESSENGER_BUILD_ASSETS');
  const count = await prepareMessenger(dist, output);
  console.log(`Prepared Android Messenger with ${count} Social web assets (+ bootstrap).`);
}
