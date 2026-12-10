// Property definitions served at the /info/<entry_type> endpoints.
// Standard properties use the official OPTIMADE definitions in ./optimade/, copied verbatim
// from https://schemas.optimade.org. Each one gets the $schema that the published entry type
// files leave out, and an x-optimade-implementation describing what this API supports.
//
// x-optimade-implementation leaves out 'response-default': the 1.3 specification text defines it,
// but the official meta schemas reject it. It is optional, so leaving it out keeps both valid.

// The meta schema matching the definition format of a property ('1.2' or '1.3')
const propertySchema = definition =>
  `https://schemas.optimade.org/meta/v${definition['x-optimade-definition'].format}/optimade/property_definition.json`;

// What this API supports for a property, given the filter field map of its entry type.
// Sorting is not supported: entries are always sorted by ID.
// A field map entry of null means filtering on the property is not implemented.
function implementation(name, fieldMap) {
  const filterable = fieldMap[name] !== undefined && fieldMap[name] !== null;
  return {
    sortable: false,
    'query-support': filterable ? 'all mandatory' : 'none',
  };
}

// Build the 'properties' of an entry info response.
// - standardDefinitions: the official entry type definition (./optimade/<entry_type>.json)
// - standardNames: names of the standard properties this API serves
// - providerDefinitions: MDDB property definitions served, by name
// - fieldMap: the filter field map of the entry type
function buildProperties({ standardDefinitions, standardNames, providerDefinitions, fieldMap }) {
  const properties = {};
  for (const name of standardNames) {
    const definition = standardDefinitions.properties[name];
    if (!definition) throw new Error(`No standard definition for '${name}' in ${standardDefinitions.$id}`);
    properties[name] = {
      $schema: propertySchema(definition),
      ...definition,
      'x-optimade-implementation': implementation(name, fieldMap),
    };
  }
  for (const [name, definition] of Object.entries(providerDefinitions)) {
    properties[name] = {
      ...definition,
      'x-optimade-implementation': implementation(name, fieldMap),
    };
  }
  return properties;
}

module.exports = { buildProperties };
