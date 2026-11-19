// The web build for GitHub Pages lives in a folder: `WEB_BASE=/cricket-live npx expo export -p web`.
module.exports = ({ config }) =>
  process.env.WEB_BASE ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.WEB_BASE } } : config;
