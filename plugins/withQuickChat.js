const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withMainApplication,
  withDangerousMod,
} = require('@expo/config-plugins');

const ACTIVITY_NAME = '.quickchat.QuickChatActivity';
const SERVICE_NAME = '.quickchat.QuickChatHeadlessService';
const PACKAGE_IMPORT =
  'import com.fluffykitteninc.dompetkufluffykitten.quickchat.QuickChatPackage';
const PACKAGE_ADD = 'add(QuickChatPackage())';
const KT_FILES = [
  'QuickChatResultBridge.kt',
  'QuickChatHeadlessService.kt',
  'QuickChatModule.kt',
  'QuickChatPackage.kt',
  'QuickChatActivity.kt',
];

function withQuickChatManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const application = cfg.modResults.manifest.application?.[0];
    if (!application) return cfg;

    if (!application.activity) application.activity = [];
    const hasActivity = application.activity.some(
      (a) => a.$?.['android:name'] === ACTIVITY_NAME
    );
    if (!hasActivity) {
      application.activity.push({
        $: {
          'android:name': ACTIVITY_NAME,
          'android:theme': '@android:style/Theme.Translucent.NoTitleBar',
          'android:excludeFromRecents': 'true',
          'android:taskAffinity': '',
          'android:launchMode': 'singleInstance',
          'android:windowSoftInputMode': 'stateAlwaysVisible|adjustResize',
          'android:exported': 'false',
        },
      });
    }

    if (!application.service) application.service = [];
    const hasService = application.service.some(
      (s) => s.$?.['android:name'] === SERVICE_NAME
    );
    if (!hasService) {
      application.service.push({
        $: {
          'android:name': SERVICE_NAME,
          'android:exported': 'false',
        },
      });
    }

    return cfg;
  });
}

function withQuickChatMainApplication(config) {
  return withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;

    if (!contents.includes(PACKAGE_IMPORT)) {
      const importMatch = contents.match(/import expo\.modules\.ReactNativeHostWrapper/);
      if (importMatch) {
        contents = contents.replace(
          importMatch[0],
          `${importMatch[0]}\n${PACKAGE_IMPORT}`
        );
      } else {
        contents = contents.replace(
          /(package\s+[^\n]+\n)/,
          `$1\n${PACKAGE_IMPORT}\n`
        );
      }
    }

    if (!contents.includes(PACKAGE_ADD)) {
      const applyMatch = contents.match(
        /PackageList\(this\)\.packages\.apply\s*\{/
      );
      if (applyMatch) {
        contents = contents.replace(
          applyMatch[0],
          `${applyMatch[0]}\n              ${PACKAGE_ADD}`
        );
      }
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
}

function withQuickChatKotlinFiles(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const srcDir = path.join(projectRoot, 'plugins', 'android', 'quickchat');
      const destDir = path.join(
        projectRoot,
        'android',
        'app',
        'src',
        'main',
        'java',
        'com',
        'fluffykitteninc',
        'dompetkufluffykitten',
        'quickchat'
      );

      fs.mkdirSync(destDir, { recursive: true });
      for (const fileName of KT_FILES) {
        fs.copyFileSync(path.join(srcDir, fileName), path.join(destDir, fileName));
      }

      return cfg;
    },
  ]);
}

module.exports = function withQuickChat(config) {
  config = withQuickChatManifest(config);
  config = withQuickChatMainApplication(config);
  config = withQuickChatKotlinFiles(config);
  return config;
};
