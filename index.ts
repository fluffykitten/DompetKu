import { registerRootComponent } from 'expo';
import { AppRegistry, Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import App from './App';
import { widgetTaskHandler } from './src/widgets/WidgetTaskHandler';
import { quickChatHeadlessTask } from './src/services/chatProcessorService';

if (Platform.OS === 'android') {
  registerWidgetTaskHandler(widgetTaskHandler);
  AppRegistry.registerHeadlessTask('DompetKuQuickChatTask', () => quickChatHeadlessTask);
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
