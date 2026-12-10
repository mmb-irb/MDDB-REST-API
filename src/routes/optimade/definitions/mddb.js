// OPTIMADE Property Definitions for the MDDB provider-specific properties (prefix '_mddb_').
// Each definition follows the Property Definition format of the OPTIMADE 1.3 specification.
//
// Definitions are grouped by the concept they describe, which sets their $id:
// - common: metadata of a simulated system, served the same way by structures and trajectories
// - structures, trajectories, references: properties that only exist for that entry type
// A property name served by two entry types with different meanings (e.g. '_mddb_method')
// is two different definitions with different $id.

const UNITS = require('./units');
const { DEFS_BASE } = require('./base');

const MDDB_PROPERTIES_BASE = `${DEFS_BASE}/v1/properties/mddb`;
const PROPERTY_SCHEMA = 'https://schemas.optimade.org/meta/v1.2/optimade/property_definition.json';

const JSON_TYPES = {
  string: 'string',
  integer: 'integer',
  float: 'number',
  boolean: 'boolean',
  timestamp: 'string',
  list: 'array',
  dictionary: 'object',
};

// Build one (possibly inner) level of a property definition
function level({ optimadeType, nullable = true, unit = 'inapplicable', dimensions, items, properties, required }) {
  const definition = {
    'x-optimade-type': optimadeType,
    type: nullable ? [JSON_TYPES[optimadeType], 'null'] : [JSON_TYPES[optimadeType]],
    'x-optimade-unit': unit,
  };
  if (dimensions) definition['x-optimade-dimensions'] = dimensions;
  if (items) definition.items = level(items);
  if (properties) {
    definition.properties = {};
    for (const [key, value] of Object.entries(properties)) {
      definition.properties[key] = level(value);
    }
  }
  if (required) definition.required = required;
  return definition;
}

// Collect the unit symbols used at any level of a definition
function collectUnits(definition, symbols = new Set()) {
  const unit = definition['x-optimade-unit'];
  if (unit !== 'inapplicable' && unit !== 'dimensionless') symbols.add(unit);
  if (definition.items) collectUnits(definition.items, symbols);
  if (definition.properties) Object.values(definition.properties).forEach(inner => collectUnits(inner, symbols));
  return symbols;
}

// Build the outermost level of a property definition
function property({ category, name, title, description, examples, ...rest }) {
  const inner = level(rest);
  const unitSymbols = [...collectUnits(inner)];
  const definition = {
    $schema: PROPERTY_SCHEMA,
    $id: `${MDDB_PROPERTIES_BASE}/${category}/${name}`,
    title,
    'x-optimade-type': inner['x-optimade-type'],
    'x-optimade-definition': {
      kind: 'property',
      version: '1.0.0',
      format: '1.2',
      name,
      label: `${name}_mddb_${category}`,
    },
    'x-optimade-unit': inner['x-optimade-unit'],
  };
  if (unitSymbols.length) {
    definition['x-optimade-unit-definitions'] = unitSymbols.map(symbol => {
      const unit = UNITS[symbol];
      if (!unit) throw new Error(`Missing unit definition for '${symbol}' in property '${name}'`);
      return unit;
    });
  }
  Object.assign(definition, inner, { description });
  if (examples) definition.examples = examples;
  return definition;
}

// A list of free-text strings
function stringList(dimensionName) {
  return {
    optimadeType: 'list',
    dimensions: { names: [`_mddb_dim_${dimensionName}`], sizes: [null] },
    items: { optimadeType: 'string', nullable: false },
  };
}

// Metadata of the simulated system, shared by structures and trajectories
const COMMON = {
  _mddb_name: property({
    category: 'common', name: '_mddb_name', title: 'System name',
    optimadeType: 'string',
    description: 'Name of the simulated system, as given by the authors of the simulation.',
    examples: ['Human Pyruvate Kinase (PKLR) WT APO form'],
  }),
  _mddb_description: property({
    category: 'common', name: '_mddb_description', title: 'System description',
    optimadeType: 'string',
    description: 'Free-text description of the simulated system and of how it was simulated, as given by the authors of the simulation.',
  }),
  _mddb_pdb_ids: property({
    category: 'common', name: '_mddb_pdb_ids', title: 'PDB IDs',
    ...stringList('pdb_ids'),
    description: [
      'Accession codes of the Protein Data Bank (PDB) structures the simulated system is based on.',
      '',
      '**Requirements/Conventions**:',
      '',
      '- Each item is a 4-character PDB accession code in uppercase.',
      '- Each PDB structure is described by the references entry with the same `id`.',
    ].join('\n'),
    examples: [['2VGB']],
  }),
  _mddb_collections: property({
    category: 'common', name: '_mddb_collections', title: 'Collections',
    ...stringList('collections'),
    description: 'Identifiers of the MDDB collections the simulated system belongs to.',
    examples: [['cv19']],
  }),
  _mddb_program: property({
    category: 'common', name: '_mddb_program', title: 'Simulation program',
    optimadeType: 'string',
    description: [
      'Name of the software used to run the simulation, as given by the authors of the simulation.',
      '',
      '**Requirements/Conventions**:',
      '',
      '- The name is free text and it is not normalized, e.g. both `Amber` and `AMBER` occur.',
    ].join('\n'),
    examples: ['GROMACS', 'Amber', 'OpenMM'],
  }),
  _mddb_method: property({
    category: 'common', name: '_mddb_method', title: 'Simulation method',
    optimadeType: 'string',
    description: 'Simulation method, as given by the authors of the simulation.',
    examples: ['Classical MD', 'Umbrella sampling'],
  }),
  _mddb_temperature_k: property({
    category: 'common', name: '_mddb_temperature_k', title: 'Temperature',
    optimadeType: 'float', unit: 'K',
    description: 'Temperature of the simulation in kelvin (K).',
    examples: [300, 310],
  }),
  _mddb_force_field: property({
    category: 'common', name: '_mddb_force_field', title: 'Force fields',
    ...stringList('force_fields'),
    description: [
      'Names of the force fields used in the simulation, as given by the authors of the simulation.',
      '',
      '**Requirements/Conventions**:',
      '',
      '- A system may combine several force fields, e.g. one for the protein and one for a ligand.',
    ].join('\n'),
    examples: [['Amber ff14SB', 'GAFF2'], ['CHARMM36m']],
  }),
  _mddb_ensemble: property({
    category: 'common', name: '_mddb_ensemble', title: 'Thermodynamic ensemble',
    optimadeType: 'string',
    description: 'Thermodynamic ensemble of the simulation, as given by the authors of the simulation.',
    examples: ['NPT', 'NVT'],
  }),
  _mddb_water_model: property({
    category: 'common', name: '_mddb_water_model', title: 'Water model',
    optimadeType: 'string',
    description: 'Water model used in the simulation, as given by the authors of the simulation.',
    examples: ['TIP3P', 'OPC'],
  }),
  _mddb_box_type: property({
    category: 'common', name: '_mddb_box_type', title: 'Box type',
    optimadeType: 'string',
    description: [
      'Shape of the simulation box, as given by the authors of the simulation.',
      '',
      '**Requirements/Conventions**:',
      '',
      '- The name is free text and it is not normalized, e.g. both `cubic` and `Cubic` occur.',
    ].join('\n'),
    examples: ['cubic', 'Octahedral', 'Triclinic'],
  }),
};

// Properties only served by structures (one entry per MDDB project)
const STRUCTURES = {
  _mddb_authors: property({
    category: 'structures', name: '_mddb_authors', title: 'Authors',
    ...stringList('authors'),
    description: 'Names of the authors of the simulation, as given by them.',
    examples: [['Jorda, L', 'Gelpi, J.L.']],
  }),
  _mddb_license: property({
    category: 'structures', name: '_mddb_license', title: 'License',
    optimadeType: 'string',
    description: 'Text of the license the simulation data is released under.',
  }),
  _mddb_license_url: property({
    category: 'structures', name: '_mddb_license_url', title: 'License URL',
    optimadeType: 'string',
    description: 'URL of the license the simulation data is released under.',
    examples: ['https://creativecommons.org/licenses/by/4.0/'],
  }),
  _mddb_citation: property({
    category: 'structures', name: '_mddb_citation', title: 'Citation',
    optimadeType: 'string',
    description: 'Publication to cite when using the simulation data, as given by the authors of the simulation.',
  }),
  _mddb_simulation_length_ns: property({
    category: 'structures', name: '_mddb_simulation_length_ns', title: 'Simulation length',
    optimadeType: 'float', unit: 'ns',
    description: 'Length of the simulation in nanoseconds (ns), as given by the authors of the simulation.',
    examples: [1000],
  }),
  _mddb_frame_count: property({
    category: 'structures', name: '_mddb_frame_count', title: 'Number of frames',
    optimadeType: 'integer', unit: 'dimensionless',
    description: 'Number of frames of the main trajectory of the project.',
    examples: [10001],
  }),
  _mddb_md_program_version: property({
    category: 'structures', name: '_mddb_md_program_version', title: 'Simulation program version',
    optimadeType: 'string',
    description: 'Version of the software in `_mddb_program`, as given by the authors of the simulation.',
    examples: ['2023.2', '20'],
  }),
};

// Properties only served by trajectories (one entry per MD run of an MDDB project)
const TRAJECTORIES = {
  _mddb_reference_structure_id: property({
    category: 'trajectories', name: '_mddb_reference_structure_id', title: 'Structure ID',
    optimadeType: 'string', nullable: false,
    description: [
      'ID of the structures entry (the MDDB project) this trajectory belongs to.',
      '',
      '**Requirements/Conventions**:',
      '',
      '- The trajectory `id` is this value followed by a dot and `_mddb_md_number`.',
    ].join('\n'),
    examples: ['A0001'],
  }),
  _mddb_md_number: property({
    category: 'trajectories', name: '_mddb_md_number', title: 'MD number',
    optimadeType: 'integer', unit: 'dimensionless', nullable: false,
    description: 'Position of this MD run within its MDDB project, starting at 1.',
    examples: [1],
  }),
  _mddb_md_name: property({
    category: 'trajectories', name: '_mddb_md_name', title: 'MD name',
    optimadeType: 'string',
    description: 'Name of this MD run within its MDDB project, as given by the authors of the simulation.',
    examples: ['replica 1'],
  }),
  _mddb_atom_count: property({
    category: 'trajectories', name: '_mddb_atom_count', title: 'Number of atoms',
    optimadeType: 'integer', unit: 'dimensionless',
    description: 'Number of atoms in the simulated system.',
    examples: [31632],
  }),
  _mddb_total_time_ns: property({
    category: 'trajectories', name: '_mddb_total_time_ns', title: 'Total time',
    optimadeType: 'float', unit: 'ns',
    description: 'Simulated time of this MD run in nanoseconds (ns).',
    examples: [500],
  }),
  _mddb_timestep_fs: property({
    category: 'trajectories', name: '_mddb_timestep_fs', title: 'Integration time step',
    optimadeType: 'float', unit: 'fs',
    description: 'Time step of the integration of the equations of motion in femtoseconds (fs).',
    examples: [2],
  }),
  _mddb_frame_step_ns: property({
    category: 'trajectories', name: '_mddb_frame_step_ns', title: 'Time between frames',
    optimadeType: 'float', unit: 'ns',
    description: 'Simulated time between two consecutive frames of the trajectory in nanoseconds (ns).',
    examples: [0.01],
  }),
};

// Properties only served by references (one entry per PDB structure)
const REFERENCES = {
  _mddb_pdb_id: property({
    category: 'references', name: '_mddb_pdb_id', title: 'PDB ID',
    optimadeType: 'string',
    description: 'Accession code of the Protein Data Bank (PDB) structure, in uppercase.',
    examples: ['2VGB'],
  }),
  _mddb_class: property({
    category: 'references', name: '_mddb_class', title: 'Macromolecule class',
    optimadeType: 'string',
    description: 'Classification of the macromolecule as given by the PDB.',
    examples: ['TRANSFERASE'],
  }),
  _mddb_method: property({
    category: 'references', name: '_mddb_method', title: 'Experimental method',
    optimadeType: 'string',
    description: 'Experimental method used to determine the structure, as given by the PDB.',
    examples: ['X-RAY DIFFRACTION', 'ELECTRON MICROSCOPY'],
  }),
  _mddb_organisms: property({
    category: 'references', name: '_mddb_organisms', title: 'Source organisms',
    ...stringList('organisms'),
    description: 'Scientific names of the organisms the macromolecules come from, as given by the PDB.',
    examples: [['HOMO SAPIENS']],
  }),
  _mddb_chain_uniprots: property({
    category: 'references', name: '_mddb_chain_uniprots', title: 'UniProt accession by chain',
    optimadeType: 'list',
    dimensions: { names: ['_mddb_dim_chains'], sizes: [null] },
    items: {
      optimadeType: 'dictionary',
      nullable: false,
      properties: {
        chain: { optimadeType: 'string', nullable: false },
        uniprot: { optimadeType: 'string' },
      },
      required: ['chain', 'uniprot'],
    },
    description: [
      'UniProt accession of the protein in each chain of the PDB structure.',
      '',
      '**Requirements/Conventions**:',
      '',
      '- Each list item MUST be a dictionary with the following keys:',
      '',
      '    - **chain**: REQUIRED; String.',
      '      Chain identifier in the PDB structure.',
      '',
      '    - **uniprot**: REQUIRED; String or null.',
      '      UniProt accession of the protein in the chain, or null if the chain has none.',
    ].join('\n'),
    examples: [[{ chain: 'A', uniprot: 'P30613' }, { chain: 'B', uniprot: 'P30613' }]],
  }),
};

module.exports = { COMMON, STRUCTURES, TRAJECTORIES, REFERENCES };
