import "server-only";
import { getAulaGuardServerConfig as getPureConfig } from "./private-persistence-config";

export function getAulaGuardServerConfig() {
  return getPureConfig();
}
