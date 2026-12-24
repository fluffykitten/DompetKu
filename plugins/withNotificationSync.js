const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withMainApplication,
  withDangerousMod,
} = require('@expo/config-plugins');

const SERVICE_NAME = '.notificationsync.DompetKuNotificationListener';
const PACKAGE_IMPORT =
  'import com.fluffykitteninc.dompetkufluffykitten.notificationsync.NotificationSyncPackage';
const PACKAGE_ADD = 'add(NotificationSyncPackage())';
const KT_FILES = [
  'NotificationSyncStorage.kt',
  'DompetKuNotificationListener.kt',
  'NotificationSyncModule.kt',
  'NotificationSyncPackage.kt',
];

function withNotificationSyncManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults;
    const application = manifest.manifest.application?.[0];
    if (!application) {
      return cfg;
    }

    if (!application.service) {
      application.service = [];
    }

    const exists = application.service.some(
      (svc) => svc.$?.['android:name'] === SERVICE_NAME
    );

    if (!exists) {
      application.service.push({
        $: {
          'android:name': SERVICE_NAME,
          'android:label': 'DompetKu Auto-Sync',
          'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
          'android:exported': 'true',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name': 'android.service.notification.NotificationListenerService',
                },
              },
            ],
          },
        ],
      });
    }

    return cfg;
  });
}

function withNotificationSyncMainApplication(config) {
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

function withNotificationSyncKotlinFiles(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const srcDir = path.join(projectRoot, 'plugins', 'android', 'notificationsync');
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
        'notificationsync'
      );

      fs.mkdirSync(destDir, { recursive: true });
      for (const fileName of KT_FILES) {
        fs.copyFileSync(path.join(srcDir, fileName), path.join(destDir, fileName));
      }

      return cfg;
    },
  ]);
}

module.exports = function withNotificationSync(config) {
  config = withNotificationSyncManifest(config);
  config = withNotificationSyncMainApplication(config);
  config = withNotificationSyncKotlinFiles(config);
  return config;
};
