// Overgenomen uit EZ-Tree (MIT, zie ../LICENSE); alleen de voorinstellingen die de rolluik-tuin gebruikt.
import ashMedium from './ash_medium.json';
import aspenMedium from './aspen_medium.json';
import bush1 from './bush_1.json';
import bush2 from './bush_2.json';
import oakMedium from './oak_medium.json';
import oakLarge from './oak_large.json';
import TreeOptions from '../options';

export const TreePreset = {
  'Ash Medium': ashMedium,
  'Aspen Medium': aspenMedium,
  'Bush 1': bush1,
  'Bush 2': bush2,
  'Oak Medium': oakMedium,
  'Oak Large': oakLarge,
};

/**
 * @param {string} name The name of the preset to load
 * @returns {TreeOptions}
 */
export function loadPreset(name) {
  const preset = TreePreset[name];
  return preset ? structuredClone(preset) : new TreeOptions();
}
