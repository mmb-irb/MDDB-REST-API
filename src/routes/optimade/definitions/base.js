// Base of the $id of every MDDB definition (properties and units).
// The $id is the same in every node: the URL where the main MDDB node (mdposit) serves the
// definition. Every node also serves the definitions under its own /optimade/defs (see ../defs.js).
const DEFS_BASE = 'https://mdposit.mddbr.eu/api/optimade/defs';

module.exports = { DEFS_BASE };
