'use strict';
// Test-only preload (`node -r <this file> hooks/bin/sir-hook.js <event>`): every attempt to load
// lib/policy.js throws Error('policy broken'), as if the module had a syntax error. Drives the
// dispatcher's fallback READ_TOOLS path without any switch in shipped code.
const path = require('path');
const Module = require('module');

const POLICY = path.join(__dirname, '..', '..', 'lib', 'policy.js');
const load = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (Module._resolveFilename(request, parent, isMain) === POLICY) throw new Error('policy broken');
  return load.apply(this, arguments);
};
