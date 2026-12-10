// OPTIMADE Physical Unit Definitions for the units used by MDDB provider-specific properties.
// Kelvin is the standard OPTIMADE definition, copied verbatim from schemas.optimade.org.
// Nanosecond and femtosecond have no standard OPTIMADE definition, so they are defined here
// in terms of the standard second.

const kelvin = require('./optimade/kelvin.json');
const { DEFS_BASE } = require('./base');

const SECOND_ID = 'https://schemas.optimade.org/defs/v1.2/units/si/general/second';
const MDDB_UNITS_BASE = `${DEFS_BASE}/v1/units/mddb`;

function secondSubmultiple({ name, symbol, exponent }) {
  return {
    $schema: 'https://schemas.optimade.org/meta/v1.2/optimade/physical_unit_definition.json',
    $id: `${MDDB_UNITS_BASE}/${name}`,
    title: name,
    symbol,
    'display-symbol': symbol,
    description: `A unit of time equal to 10^${exponent} second.`,
    standard: { name: 'gnu units', symbol },
    'defining-relation': {
      'base-units': [{ symbol: 's', id: SECOND_ID }],
      'base-units-expression': 's',
      scale: { exponent },
    },
    'x-optimade-definition': {
      label: `${name}_mddb`,
      kind: 'unit',
      format: '1.2',
      version: '1.0.0',
      name,
    },
  };
}

const UNITS = {
  K: kelvin,
  ns: secondSubmultiple({ name: 'nanosecond', symbol: 'ns', exponent: -9 }),
  fs: secondSubmultiple({ name: 'femtosecond', symbol: 'fs', exponent: -15 }),
};

module.exports = UNITS;
