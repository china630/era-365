import {
  fiscalize,
  listDevicesForContext,
  refundForSatellite,
  saleForSatellite,
  voidForSatellite,
} from "./facade";
import {
  listDevices,
  resolveDefaultDevices,
} from "./defaults";
import {
  createMemoryDeviceDirectory,
  getDeviceDirectory,
  resetDeviceDirectoryForTests,
  setDeviceDirectory,
  type DeviceDirectory,
} from "./device-directory";
import {
  createMemoryIdempotencyStore,
  getIdempotencyStore,
  resetIdempotencyStoreForTests,
  setIdempotencyStore,
} from "./idempotency";
import {
  getFiscalSaleQueueStore,
  resetFiscalSaleQueueStoreForTests,
  setFiscalSaleQueueStore,
} from "./sale-queue";
import {
  resolveFiscalDriver,
  resolveFiscalDriverByProvider,
  resolveFiscalProviderName,
} from "./drivers/registry";
import { MockFiscalDriver } from "./drivers/mock";
import { NbcFiscalDriverStub } from "./drivers/nbc-stub";
import { NbcFiscalDriverHttp } from "./drivers/nbc-http";
import { CybernetFiscalDriverStub } from "./drivers/cybernet-stub";
import { CybernetFiscalDriverHttp } from "./drivers/cybernet-http";
import { OmnitechFiscalDriver } from "./drivers/omnitech";

export type {
  FiscalDeviceKind,
  FiscalDeviceStatus,
  FiscalDeviceRef,
  FiscalContext,
  SaleLine,
  Tender,
  TenderExternal,
  SaleInput,
  SaleResult,
  FiscalReceiptKind,
  FiscalReceiptMetadata,
  RefundInput,
  VoidInput,
  DeviceShiftInput,
  DeviceReportResult,
  BankAuthInput,
  BankAuthResult,
  DeviceStatusResult,
  FiscalizeInput,
  FiscalizeResult,
  SaleForSatelliteOutcome,
  FiscalDriver,
} from "./types";

export { FiscalError, FISCAL_ERROR } from "./types";
export { tendersNeedIntegratedBankAuth } from "./tender-auth";

export {
  fiscalize,
  saleForSatellite,
  refundForSatellite,
  voidForSatellite,
  listDevices,
  listDevicesForContext,
  resolveDefaultDevices,
  resolveFiscalDriver,
  resolveFiscalDriverByProvider,
  resolveFiscalProviderName,
  getDeviceDirectory,
  setDeviceDirectory,
  createMemoryDeviceDirectory,
  resetDeviceDirectoryForTests,
  getIdempotencyStore,
  setIdempotencyStore,
  createMemoryIdempotencyStore,
  resetIdempotencyStoreForTests,
  getFiscalSaleQueueStore,
  setFiscalSaleQueueStore,
  resetFiscalSaleQueueStoreForTests,
  MockFiscalDriver,
  NbcFiscalDriverStub,
  NbcFiscalDriverHttp,
  CybernetFiscalDriverStub,
  CybernetFiscalDriverHttp,
  OmnitechFiscalDriver,
};

export {
  parseOrgFiscalSettings,
  resolveOrgFiscalSettings,
  DEFAULT_ORG_FISCAL_SETTINGS,
  type OrgFiscalSettings,
  type DepositFiscalMode,
  type MixedTenderReceiptMode,
} from "./fiscal-settings";

export {
  createMemoryFiscalSaleQueueStore,
  type FiscalSaleQueueStore,
  type FiscalSaleQueueUpsert,
  type FiscalSaleQueueRecord,
  type FiscalSaleQueueDrainTarget,
} from "./sale-queue";

export { expandSalesForMixedTenderMode } from "./mixed-tender";

export {
  drainAllFiscalSaleQueueBacklog,
  startFiscalSaleQueueBackgroundDrain,
  stopFiscalSaleQueueBackgroundDrainForTests,
  setFiscalSaleQueueDrainContextForTests,
  peekFiscalSaleQueueLastDrainSummary,
  type FiscalSaleQueueDrainContext,
  type FiscalSaleQueueDrainSummary,
  type FiscalSaleQueueDrainOrgFailure,
} from "./queue-drain";

export {
  getFiscalSaleQueueCompletionHandler,
  setFiscalSaleQueueCompletionHandler,
  notifyFiscalSaleQueueCompleted,
  type FiscalSaleQueueCompletionHandler,
} from "./queue-completion";

export type { DeviceDirectory };

export {
  FISCAL_PROVIDER_CREDENTIAL_SCHEMAS,
  credentialSchemaForProvider,
  validateFiscalDeviceCredentials,
  type ProviderCredentialSchema,
  type FiscalCredentialIssue,
} from "./credentials";
