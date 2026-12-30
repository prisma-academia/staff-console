// Generated from _workspace/tools/analytics-maps.cjs. Run only on production build artifacts.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const env = process.env;
const root = path.resolve(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const folder = pkg.dependencies.next ? path.join(env.NEXT_DIST_DIR || '.next','static') : pkg.dependencies['react-scripts'] ? path.join(env.BUILD_PATH || 'build','static') : 'dist';
if (env.PRIVATE_SOURCEMAPS !== 'true' && !pkg.dependencies['react-scripts']) process.exit(0);
const output = path.resolve(root,folder);
if (!output.startsWith(root+path.sep)) throw new Error('Expected a build directory in this project');
if (!fs.existsSync(output)) throw new Error('Missing build artifacts: ' + folder);
// Must equal the release the browser SDK reports, or frames stay minified.
const release = env.NEXT_PUBLIC_RELEASE_SHA || env.REACT_APP_RELEASE_SHA || env.VITE_RELEASE_SHA || env.VERCEL_GIT_COMMIT_SHA;
const maps = fs.readdirSync(output,{recursive:true}).filter(name=>name.endsWith('.map'));
try {
  if (env.PRIVATE_SOURCEMAPS === 'true') {
    if (!maps.length || !env.GLITCHTIP_TOKEN || !env.GLITCHTIP_ORG || !env.GLITCHTIP_PROJECT) {
      throw new Error('Private maps require maps, GLITCHTIP_TOKEN, GLITCHTIP_ORG and GLITCHTIP_PROJECT');
    }
    if (!/^[\da-f]{7,40}$/i.test(release || '')) throw new Error('Private maps require a release commit SHA');
    for (const command of ['inject','upload']) {
      const result = spawnSync('glitchtip-cli',['sourcemaps',command,output], {
        stdio:'inherit',
        env:{...env, SENTRY_URL:'https://glitchtip.prismaforge.ng',SENTRY_AUTH_TOKEN:env.GLITCHTIP_TOKEN,
          SENTRY_ORG:env.GLITCHTIP_ORG,SENTRY_PROJECT:env.GLITCHTIP_PROJECT,SENTRY_RELEASE:release},
      });
      if (result.status !== 0) throw new Error('GlitchTip sourcemap ' + command + ' failed');
    }
  }
} finally {
  for (const name of maps) {
    const file = path.resolve(output,name);
    if (!file.startsWith(output+path.sep) || fs.lstatSync(file).isSymbolicLink()) throw new Error('Unexpected map path');
    fs.unlinkSync(file);
  }
}
