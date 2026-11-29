const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const WEBVIEW_PROGUARD_MARKER = '# NTODAY_WEBVIEW_PROGUARD_RULES';
const WEBVIEW_PROGUARD_RULES = `
${WEBVIEW_PROGUARD_MARKER}
-keepattributes *Annotation*,Signature
-keep class com.reactnativecommunity.webview.** { *; }
-keep interface com.reactnativecommunity.webview.** { *; }
-keep class com.facebook.react.viewmanagers.RNCWebView** { *; }
-keep interface com.facebook.react.viewmanagers.RNCWebView** { *; }
-keep interface * extends com.facebook.react.bridge.JavaScriptModule { *; }
-keep class android.webkit.** { *; }
`;

module.exports = function withWebViewProguard(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const proguardPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro'
      );
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, 'utf8');
        if (!current.includes(WEBVIEW_PROGUARD_MARKER)) {
          fs.writeFileSync(proguardPath, `${current.trimEnd()}\n${WEBVIEW_PROGUARD_RULES}`, 'utf8');
        }
      }
      return modConfig;
    },
  ]);
};
