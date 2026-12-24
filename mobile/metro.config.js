const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Leave memory for the emulator and the native build during local packaging.
config.maxWorkers = 2;
module.exports = config;
