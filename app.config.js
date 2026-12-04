// The GitHub Pages build serves from /leximple (set via `npm run build:web`).
// Native builds must not get a baseUrl: Metro would put assets under
// `Leximple.app/leximple/`, which collides with the `Leximple` executable on
// case-insensitive filesystems.
module.exports = ({ config }) => {
  const baseUrl = process.env.EXPO_WEB_BASE_URL;
  if (!baseUrl) return config;
  return { ...config, experiments: { ...config.experiments, baseUrl } };
};
