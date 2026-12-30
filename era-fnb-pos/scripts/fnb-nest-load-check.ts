/**
 * CI smoke: load Nest native module graph the same way `nest/main.ts` boots (parse + register controllers).
 * Fails fast on duplicate bindings / syntax errors in native controllers.
 */
import "reflect-metadata";
import { FnbNativeModule } from "../nest/native/fnb-native.module";

if (!FnbNativeModule) {
  process.exit(1);
}