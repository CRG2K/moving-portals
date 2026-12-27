// Loads the simulation in Node.js for the tests.
global.Field = require('./field.js');
const Core = require('./core.js'),
  World = require('./world.js'),
  { SCENES, PATHS } = require('./scenes.js');
const wasm = process.env.PLAIN
    ? require('../core/core.plain.js')
    : require('fs').readFileSync(__dirname + '/../core/core.wasm'),
  fields = [Field(4, 5, 10), Field(6, 7, 14)];
const mk = () => {
  const W = World(fields, Core(wasm));
  Object.assign(W.PATHS, PATHS);
  return W;
};
module.exports = { mk, LIB: SCENES(), Field };
