module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // react-native-worklets powers Reanimated 4; the plugin must stay last.
    plugins: ['react-native-worklets/plugin'],
  };
};
