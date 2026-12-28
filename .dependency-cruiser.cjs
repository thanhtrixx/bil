const fs = require('node:fs');
const path = require('node:path');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectAllowedPackageEntries() {
  const packagesDir = path.join(__dirname, 'packages');
  const entries = [];
  for (const dirent of fs.readdirSync(packagesDir, { withFileTypes: true })) {
    if (!dirent.isDirectory()) continue;
    const pkgPath = path.join(packagesDir, dirent.name, 'package.json');
    if (!fs.existsSync(pkgPath)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (!pkg.exports) continue;
    const rawExports = typeof pkg.exports === 'string' ? { '.': pkg.exports } : pkg.exports;
    for (const target of Object.values(rawExports)) {
      const rel =
        typeof target === 'string' ? target : target?.import || target?.default || target?.types;
      if (!rel) continue;
      entries.push(path.posix.join(dirent.name, rel.replace(/^\.\//, '')));
    }
  }
  if (entries.length === 0) {
    throw new Error('Failed to collect any package entry points from packages/*/package.json');
  }
  return entries.sort();
}

const ALLOWED_ENTRY_PATHS = collectAllowedPackageEntries();

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-cross-package-internal',
      comment: 'Only allow importing _internal/ from within the same package.',
      severity: 'error',
      from: { path: '^(packages|apps)/([^/]+)/src/' },
      to: { path: '^(packages|apps)/[^/]+/src/.*_internal/', pathNot: '^$1/$2/src/' },
    },
    {
      name: 'no-cross-module-internal',
      comment: 'Only allow importing a module _internal/ from within the same top-level folder.',
      severity: 'error',
      from: { path: '^(packages|apps)/([^/]+)/src/([^/]+)/' },
      to: { path: '^$1/$2/src/[^/]+/_internal/', pathNot: '^$1/$2/src/$3/' },
    },
    {
      name: 'no-cross-package-deep-import',
      comment: 'Cross-package imports must go through @bil/* entry points, not another package src/ files.',
      severity: 'error',
      from: { path: '^(packages|apps)/([^/]+)/src/' },
      to: {
        path: `^packages/(?!(?:${ALLOWED_ENTRY_PATHS.map(escapeRegex).join('|')})$)[^/]+/src/`,
        pathNot: '^$1/$2/src/',
      },
    },
    {
      name: 'ui-no-audio',
      comment: '@bil/ui must not import @bil/audio.',
      severity: 'error',
      from: { path: '^packages/ui/' },
      to: { path: '^packages/audio/' },
    },
    {
      name: 'web-no-worker',
      comment: '@bil/web must not import @bil/worker.',
      severity: 'error',
      from: { path: '^apps/web/' },
      to: { path: '^apps/worker/' },
    },
    {
      name: 'shared-must-be-leaf',
      comment: '@bil/shared must remain 100% pure with zero workspace or framework dependencies.',
      severity: 'error',
      from: { path: '^packages/shared/' },
      to: {
        path: '^(packages/(game-core|game-(?!core/)[^/]+|engine|audio|scene-3d|ui|games)|apps/|node_modules/(react|react-dom|three|@react-three|zod))',
      },
    },
    {
      name: 'game-core-must-be-pure',
      comment: '@bil/game-core must remain 100% pure TypeScript + Zod without game plugins or presentation packages.',
      severity: 'error',
      from: { path: '^packages/game-core/' },
      to: {
        path: '^(packages/(game-(?!core/)[^/]+|engine|audio|scene-3d|ui|games)|apps/|node_modules/(react|react-dom|three|@react-three))',
      },
    },
    {
      name: 'game-plugins-must-be-pure-and-isolated',
      comment: 'Game plugin engines must be pure TS + Zod and must not import presentation packages or sibling games.',
      severity: 'error',
      from: { path: '^packages/game-(?!core/)([^/]+)/' },
      to: {
        path: '^(packages/(engine|audio|scene-3d|ui|game-(?!core/)[^/]+)|apps/|node_modules/(react|react-dom|three|@react-three))',
        pathNot: '^packages/game-$1/',
      },
    },
    {
      name: 'engine-must-be-pure',
      comment: '@bil/engine must be pure TypeScript without React, Three.js, or presentation packages.',
      severity: 'error',
      from: { path: '^packages/engine/' },
      to: {
        path: '^(packages/(audio|scene-3d|ui)|apps/|node_modules/(react|react-dom|three|@react-three))',
      },
    },
    {
      name: 'audio-must-be-standalone',
      comment: '@bil/audio cannot depend on React, Three.js, @bil/scene-3d, or @bil/ui.',
      severity: 'error',
      from: { path: '^packages/audio/' },
      to: {
        path: '^(packages/(scene-3d|ui)|apps/|node_modules/(react|react-dom|three|@react-three))',
      },
    },
    {
      name: 'ui-no-three-or-scene',
      comment: '@bil/ui must not import Three.js or @bil/scene-3d.',
      severity: 'error',
      from: { path: '^packages/ui/' },
      to: {
        path: '^(packages/scene-3d|apps/|node_modules/(three|@react-three))',
      },
    },
    {
      name: 'scene-3d-no-ui',
      comment: '@bil/scene-3d must not import @bil/ui.',
      severity: 'error',
      from: { path: '^packages/scene-3d/' },
      to: {
        path: '^(packages/ui|apps/)',
      },
    },
    {
      name: 'worker-no-presentation',
      comment: '@bil/worker must not import presentation packages (ui, scene-3d, audio, react, three).',
      severity: 'error',
      from: { path: '^apps/worker/' },
      to: {
        path: '^(packages/(audio|scene-3d|ui)|apps/web|node_modules/(react|react-dom|three|@react-three))',
      },
    },
  ],
  options: {
    exclude: { path: '(^|/)dist/' },
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['types', 'import', 'default'],
    },
  },
};
