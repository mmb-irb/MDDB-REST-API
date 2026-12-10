const Router = require('express').Router;
const { buildMeta, buildLinks, buildResponse, getBaseUrl, OPTIMADE_VERSION } = require('./utils');
const { buildProperties } = require('./definitions');
const mddb = require('./definitions/mddb');
const standardStructures = require('./definitions/optimade/structures.json');
const standardReferences = require('./definitions/optimade/references.json');
const standardTrajectories = require('./definitions/optimade/trajectories.json');
const structures = require('./structures');
const references = require('./references');
const trajectories = require('./trajectories');

const router = Router();

// GET /optimade/v1/info
router.get('/', (request, response) => {
  const baseUrl = getBaseUrl(request);

  const data = {
    id: '/',
    type: 'info',
    attributes: {
      api_version: OPTIMADE_VERSION,
      available_api_versions: [
        { url: `${baseUrl}/`, version: OPTIMADE_VERSION },
      ],
      formats: ['json'],
      entry_types_by_format: {
        json: ['structures', 'references', 'trajectories'],
      },
      available_endpoints: ['info', 'links', 'structures', 'references', 'trajectories'],
      is_index: false,
    },
  };

  response.json(buildResponse({
    data,
    meta: buildMeta({ query: '/info', dataReturned: 1, dataAvailable: 1, moreDataAvailable: false }),
    links: buildLinks({ baseUrl }),
  }));
});

function withoutKeys(object, keys) {
  return Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));
}

// Standard properties served by each entry type: the attributes their formatters return,
// plus 'id' and 'type'
const STRUCTURE_STANDARD_NAMES = [
  'id', 'type', 'immutable_id', 'last_modified',
  'elements', 'nelements', 'elements_ratios',
  'chemical_formula_descriptive', 'chemical_formula_reduced', 'chemical_formula_hill', 'chemical_formula_anonymous',
  'dimension_types', 'nperiodic_dimensions', 'lattice_vectors',
  'cartesian_site_positions', 'nsites', 'species_at_sites', 'species', 'assemblies', 'structure_features',
];

const REFERENCE_STANDARD_NAMES = [
  'id', 'type', 'immutable_id', 'last_modified',
  'authors', 'year', 'title', 'journal', 'doi', 'url',
];

const TRAJECTORY_STANDARD_NAMES = [
  'id', 'type', 'immutable_id', 'last_modified',
  'nframes', 'reference_frames',
  'elements', 'nelements', 'elements_ratios', 'species', 'species_at_sites', 'nsites',
  'nperiodic_dimensions', 'dimension_types', 'lattice_vectors', 'cartesian_site_positions',
];

const STRUCTURE_PROPERTIES = buildProperties({
  standardDefinitions: standardStructures,
  standardNames: STRUCTURE_STANDARD_NAMES,
  providerDefinitions: { ...mddb.COMMON, ...mddb.STRUCTURES },
  fieldMap: structures.FIELD_MAP,
});

const REFERENCE_PROPERTIES = buildProperties({
  standardDefinitions: standardReferences,
  standardNames: REFERENCE_STANDARD_NAMES,
  providerDefinitions: mddb.REFERENCES,
  fieldMap: references.FIELD_MAP,
});

const TRAJECTORY_PROPERTIES = buildProperties({
  standardDefinitions: standardTrajectories,
  standardNames: TRAJECTORY_STANDARD_NAMES,
  // Every common property but the description, which trajectories do not return
  providerDefinitions: { ...withoutKeys(mddb.COMMON, ['_mddb_description']), ...mddb.TRAJECTORIES },
  fieldMap: trajectories.FIELD_MAP,
});

// GET /optimade/v1/info/structures
router.get('/structures', (request, response) => {
  const baseUrl = getBaseUrl(request);
  const data = {
    id: 'structures',
    type: 'info',
    formats: ['json'],
    description: 'Representing a molecular dynamics structure (system topology). Maps to an MDDB project record.',
    properties: STRUCTURE_PROPERTIES,
    output_fields_by_format: { json: Object.keys(STRUCTURE_PROPERTIES) },
  };
  response.json(buildResponse({
    data,
    meta: buildMeta({ query: '/info/structures', dataReturned: 1, dataAvailable: 1, moreDataAvailable: false }),
    links: buildLinks({ baseUrl }),
  }));
});

// GET /optimade/v1/info/references
router.get('/references', (request, response) => {
  const baseUrl = getBaseUrl(request);
  const data = {
    id: 'references',
    type: 'info',
    formats: ['json'],
    description: 'Bibliographic references. Maps to PDB crystal structure records referenced by MDDB projects.',
    properties: REFERENCE_PROPERTIES,
    output_fields_by_format: { json: Object.keys(REFERENCE_PROPERTIES) },
  };
  response.json(buildResponse({
    data,
    meta: buildMeta({ query: '/info/references', dataReturned: 1, dataAvailable: 1, moreDataAvailable: false }),
    links: buildLinks({ baseUrl }),
  }));
});

// GET /optimade/v1/info/trajectories
router.get('/trajectories', (request, response) => {
  const baseUrl = getBaseUrl(request);
  const data = {
    id: 'trajectories',
    type: 'info',
    formats: ['json'],
    description: 'MD simulation trajectories. Each entry represents one MD run within an MDDB project.',
    properties: TRAJECTORY_PROPERTIES,
    output_fields_by_format: { json: Object.keys(TRAJECTORY_PROPERTIES) },
  };
  response.json(buildResponse({
    data,
    meta: buildMeta({ query: '/info/trajectories', dataReturned: 1, dataAvailable: 1, moreDataAvailable: false }),
    links: buildLinks({ baseUrl }),
  }));
});

module.exports = router;

module.exports.PROPERTIES = {
  structures: STRUCTURE_PROPERTIES,
  references: REFERENCE_PROPERTIES,
  trajectories: TRAJECTORY_PROPERTIES,
};
