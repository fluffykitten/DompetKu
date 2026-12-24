const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withMainApplication,
  withDangerousMod,
} = require('@expo/config-plugins');

const PACKAGE_IMPORT =
  'import com.fluffykitteninc.dompetkufluffykitten.appupdater.AppUpdaterPackage';
const PACKAGE_ADD = 'add(AppUpdaterPackage())';
const KT_FILES = ['AppUpdaterModule.kt', 'AppUpdaterPackage.kt'];

const PROVIDER_AUTHORITY = '${applicationId}.apkprovider';
const INSTALL_PERMISSION = 'android.permission.REQUEST_INSTALL_PACKAGES';
const FILE_PROVIDER_XML = `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
  <cache-path name="apk_cache" path="." />
  <files-path name="apk_files" path="." />
</paths>
`;

function withAppUpdaterManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;

    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }
    const hasPermission = manifest['uses-permission'].some(
      (perm) => perm.$?.['android:name'] === INSTALL_PERMISSION
    );
    if (!hasPermission) {
      manifest['uses-permission'].push({
        $: { 'android:name': INSTALL_PERMISSION },
      });
    }

    const application = manifest.application?.[0];
    if (!application) {
      return cfg;
    }

    if (!application.provider) {
      application.provider = [];
    }

    const hasProvider = application.provider.some(
      (prov) => prov.$?.['android:authorities'] === PROVIDER_AUTHORITY
    );
    if (!hasProvider) {
      application.provider.push({
        $: {
          'android:name': 'androidx.core.content.FileProvider',
          'android:authorities': PROVIDER_AUTHORITY,
          'android:exported': 'false',
          'android:grantUriPermissions': 'true',
        },
        'meta-data': [
          {
            $: {
              'android:name': 'android.support.FILE_PROVIDER_PATHS',
              'android:resource': '@xml/apk_updater_paths',
            },
          },
        ],
      });
    }

    return cfg;
  });
}

function withAppUpdaterMainApplication(config) {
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

function withAppUpdaterFiles(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const srcDir = path.join(projectRoot, 'plugins', 'android', 'appupdater');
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
        'appupdater'
      );

      fs.mkdirSync(destDir, { recursive: true });
      for (const fileName of KT_FILES) {
        fs.copyFileSync(path.join(srcDir, fileName), path.join(destDir, fileName));
      }

      const xmlDir = path.join(
        projectRoot,
        'android',
        'app',
        'src',
        'main',
        'res',
        'xml'
      );
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(path.join(xmlDir, 'apk_updater_paths.xml'), FILE_PROVIDER_XML, 'utf8');

      return cfg;
    },
  ]);
}

module.exports = function withAppUpdater(config) {
  config = withAppUpdaterManifest(config);
  config = withAppUpdaterMainApplication(config);
  config = withAppUpdaterFiles(config);
  return config;
};
