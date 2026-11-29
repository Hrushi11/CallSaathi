module.exports = {
  root: true,
  extends: '@react-native',
  rules: {
    // Styles are computed from theme tokens at render time, so most are inline.
    'react-native/no-inline-styles': 'off',
  },
};
