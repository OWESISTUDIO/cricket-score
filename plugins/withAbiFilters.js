const { withGradleProperties } = require('expo/config-plugins');

/**
 * Drop emulator-only ABIs (x86, x86_64) from release builds so the APK
 * only ships native libraries for real devices: armeabi-v7a + arm64-v8a.
 * React Native reads the `reactNativeArchitectures` gradle property.
 */
function withAbiFilters(config) {
  return withGradleProperties(config, (config) => {
    const key = 'reactNativeArchitectures';
    const value = 'armeabi-v7a,arm64-v8a';
    const existing = config.modResults.find(
      (item) => item.type === 'property' && item.key === key
    );
    if (existing) {
      existing.value = value;
    } else {
      config.modResults.push({ type: 'property', key, value });
    }
    return config;
  });
}

module.exports = withAbiFilters;
