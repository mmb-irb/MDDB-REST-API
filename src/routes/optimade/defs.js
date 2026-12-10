// MDDB OPTIMADE definitions (properties and units), served under /optimade/defs so their $id resolves.
// Every node serves them, but the $id always points to the main MDDB node (see definitions/base.js).
//
// A definition with $id <DEFS_BASE>/<path> is served at /optimade/defs/<path> and, like the
// official OPTIMADE schemas, also at /optimade/defs/<path>.json.
// /optimade/defs lists the $id of every definition.
const Router = require('express').Router;
const { DEFS_BASE } = require('./definitions/base');
const mddb = require('./definitions/mddb');
const UNITS = require('./definitions/units');

// Definitions by their path under DEFS_BASE
// Units defined elsewhere (e.g. the standard kelvin) are not ours to serve
const DEFINITIONS = {};
const ownDefinitions = [
  ...Object.values(mddb).flatMap(group => Object.values(group)),
  ...Object.values(UNITS),
].filter(definition => definition.$id.startsWith(`${DEFS_BASE}/`));
for (const definition of ownDefinitions) {
  const path = definition.$id.slice(DEFS_BASE.length);
  const previous = DEFINITIONS[path];
  if (previous && previous !== definition) throw new Error(`Two different definitions share the $id ${definition.$id}`);
  DEFINITIONS[path] = definition;
}

const router = Router();

router.get('/', (request, response) => {
  response.json({ definitions: Object.values(DEFINITIONS).map(definition => definition.$id).sort() });
});

router.get(/.*/, (request, response) => {
  const path = request.path.replace(/\.json$/, '');
  const definition = DEFINITIONS[path];
  if (!definition) {
    return response.status(404).json({ errors: [{ title: `No definition at '${request.path}'`, status: '404' }] });
  }
  response.json(definition);
});

module.exports = router;
module.exports.DEFINITIONS = DEFINITIONS;
