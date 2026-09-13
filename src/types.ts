/* Response shapes of the eSIMfly Business API v1. Field names match the API exactly. */

export type Currency = 'USD' | 'IQD' | 'EUR' | (string & {});

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

// ---- Balance -------------------------------------------------------------------------------

export interface Balance {
  balance: number;
  currency: Currency;
  /** Enterprise accounts only. */
  source?: 'enterprise';
  account?: string;
  live?: boolean;
  as_of?: string;
}

// ---- Packages ------------------------------------------------------------------------------

export type PackageType = 'local' | 'regional' | 'global' | 'enterprise' | (string & {});

export interface PackageOperator {
  operatorName: string;
  networkType: string;
}

export interface PackageLocationNetwork {
  locationName: string;
  locationLogo: string;
  operatorList: PackageOperator[];
}

export interface PackageNetwork {
  network_id: number | null;
  network_name: string | null;
  network_type: string | null;
  country_code: string | null;
  country_name: string | null;
  country_iso2: string | null;
  continent: string | null;
  mcc_code: string | null;
  mnc_code: string | null;
}

export interface Package {
  /** Opaque — store and send back verbatim. */
  package_code: string;
  name: string;
  region: string;
  type: PackageType;
  data_amount_gb: number;
  validity_days: number;
  /** Your buy price in `currency`. Apply your own margin. */
  cost: number;
  currency: Currency;
  features: { voice_minutes?: number; sms_count?: number; is_rechargeable?: boolean };
  is_unlimited: boolean;
  has_voice?: boolean;
  has_sms?: boolean;
  /** ISO alpha-2 codes covered (eSIMfly-network packages). */
  countries?: string[];
  locationNetworkList?: PackageLocationNetwork[];
  networks?: PackageNetwork[];
  provider?: string;
  // O2 / Vodafone / Bouygues extras
  phone_number?: { country?: string; prefix?: string } | null;
  network_carrier?: string | null;
  has_5g?: boolean;
  has_hotspot?: boolean;
  can_extend?: boolean;
  is_recurring?: boolean;
  activation_policy?: 'immediate' | 'first_use' | (string & {});
  data_breakdown?: { uk_data_gb?: number; roaming_data_gb?: number } | null;
  voice_details?: Record<string, unknown> | null;
  [extra: string]: unknown;
}

export interface ListPackagesParams {
  search?: string;
  type?: PackageType;
  page?: number;
  /** Max 100. */
  limit?: number;
}

export interface PackagesPage {
  packages: Package[];
  pagination: Pagination;
}

// ---- Orders --------------------------------------------------------------------------------

export interface CreateOrderParams {
  packageCode: string;
  /** 1–10. Default 1. */
  quantity?: number;
  /**
   * Your own unique id for this purchase (max 200 chars). A retry with the same key returns the
   * original order instead of charging again. Strongly recommended.
   */
  idempotencyKey?: string;
  /** O2 / Vodafone packages with `is_recurring` only. */
  recurring?: boolean;
  /** Per-order webhook URL for asynchronously provisioned packages. */
  callbackUrl?: string;
}

export interface OrderedEsim {
  iccid: string;
  lpaString: string;
  /** `data:image/png;base64,...` — prefer rendering your own QR from `lpaString`. */
  qrCodeUrl: string;
  directAppleInstallUrl: string;
  directAndroidInstallUrl?: string;
  status: string;
  imsi?: string | null;
  msisdn?: string | null;
  sim_status?: string | null;
  esim_status?: string | null;
  profile_status?: string | null;
  unlimited?: boolean;
  /** Bytes. 1073741824 = 1 GB. */
  total_volume?: number | null;
  total_duration?: number | null;
  expired_time?: string | null;
  isPending: boolean;
}

export interface CreateOrderResponse {
  success: true;
  message: string;
  orderReference: string;
  esimId?: number | null;
  packageName: string;
  newBalance?: number;
  currency?: Currency;
  lpaString?: string;
  qrCodeUrl?: string;
  directAppleInstallUrl?: string;
  paymentMethod?: 'balance';
  status: 'completed' | 'pending_details' | (string & {});
  amount: number;
  profit?: number;
  final_price?: number;
  processing_time_ms?: number;
  isPending?: boolean;
  /** True when this response is the replay of an earlier order with the same idempotency key. */
  duplicate?: boolean;
  esims: OrderedEsim[];
}

export interface OrderStatusEsim {
  iccid: string | null;
  status: string;
  imsi?: string | null;
  msisdn?: string | null;
  sim_status?: string | null;
  esim_status?: string | null;
  profile_status?: string | null;
  qrCodeUrl?: string;
  directAppleInstallUrl?: string;
  directAndroidInstallUrl?: string;
  lpaString?: string;
  isPending: boolean;
  unlimited?: boolean;
  totalVolume?: number | null;
  totalDuration?: number | null;
  expiredTime?: string | null;
}

export interface OrderStatus {
  id: number;
  packageName: string;
  packageCode: string;
  status: string;
  amount: number;
  finalPrice?: number;
  orderDate?: string;
  orderReference: string;
  paymentMethod?: string;
  paymentStatus?: string;
  esim: OrderStatusEsim;
}

export interface OrderStatusResponse {
  success: true;
  order: OrderStatus;
}

export interface ListOrdersParams {
  page?: number;
  limit?: number;
  status?: 'all' | 'pending' | 'completed' | 'failed' | 'cancelled';
  from_date?: string;
  to_date?: string;
  search?: string;
  sort_by?: 'created_at' | 'amount' | 'status';
  sort_order?: 'asc' | 'desc';
}

export interface OrderListItem {
  id: number;
  order_reference: string;
  package_name: string;
  package_code: string;
  amount: number;
  currency: Currency;
  status: string;
  flag_url: string | null;
  created_at: string;
  esim?: {
    iccid: string | null;
    imsi?: string | null;
    msisdn?: string | null;
    sim_status?: string | null;
    esim_status?: string | null;
    profile_status?: string | null;
    unlimited?: boolean;
    total_volume?: number | null;
    total_duration?: number | null;
    expired_time?: string | null;
  } | null;
}

export interface OrdersPage {
  orders: OrderListItem[];
  summary: { total_orders: number; total_revenue: number };
  pagination: Pagination;
}

// ---- eSIMs ---------------------------------------------------------------------------------

export type EsimIdentifier = { iccid: string; esimId?: never } | { esimId: number; iccid?: never };

export type EsimStatusValue = 'NEW' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED' | 'DEPLETED' | 'DELETED' | (string & {});

export interface EsimDataUsage {
  total_mb: number;
  used_mb: number;
  remaining_mb: number;
  usage_percentage: number;
  is_unlimited: boolean;
}

export interface EsimValidity {
  days: number | null;
  activated_at: string | null;
  expires_at: string | null;
  is_expired: boolean;
}

export interface Esim {
  id: number;
  iccid: string;
  package_name: string;
  package_code: string;
  countries: string[];
  status: EsimStatusValue;
  data: EsimDataUsage;
  validity: EsimValidity;
  qr_code: string | null;
  qr_code_base64?: string;
  manual_installation: { smdp_address: string; activation_code: string; lpa_format: string } | null;
  direct_apple_installation_url: string | null;
  direct_android_installation_url?: string | null;
  flag_url: string | null;
  created_at: string;
  is_pending?: boolean;
  phone_number?: string | null;
  imsi?: string | null;
  sim_status?: string | null;
  esim_status?: string | null;
  profile_status?: string | null;
  [extra: string]: unknown;
}

export interface ListEsimsParams {
  search?: string;
  status?: 'all' | EsimStatusValue;
  page?: number;
  limit?: number;
  include_base64?: boolean;
}

export interface EsimsPage {
  esims: Esim[];
  pagination: Pagination;
}

export interface EsimUsage {
  esim: { iccid: string; order_id: string | null; package_name: string; status: EsimStatusValue };
  data: EsimDataUsage;
  validity: EsimValidity;
}

export interface EsimLiveStatus {
  iccid: string;
  status: EsimStatusValue;
  esim_status: string | null;
  smdp_status: string | null;
  profile: 'Enabled' | 'Disabled' | 'Not Installed' | (string & {}) | null;
  unlimited: boolean;
  last_network: {
    operator: string | null;
    mcc: string | null;
    mnc: string | null;
    country: string | null;
    country_iso2: string | null;
    connection_type: string | null;
  };
  device: { model: string | null; imei: string | null };
  activation_date: string | null;
  last_usage_date: string | null;
  expiry_date: string | null;
  data_usage: { used_gb: number; total_gb: number | null; unlimited: boolean };
}

export interface NetworkEvent {
  time: string;
  event_type: 'attach' | 'data_session' | 'location_update' | (string & {});
  req_type: string | null;
  operator: string | null;
  mcc: string | null;
  mnc: string | null;
  country: string | null;
  country_iso2: string | null;
  msisdn: string | null;
  apn: string | null;
  connection_type: string | null;
  data_response: string | null;
  is_allowed: boolean;
}

export interface NetworkEvents {
  iccid: string;
  total_events: number;
  wrong_network_count: number;
  events: NetworkEvent[];
}

export interface UsageReport {
  iccid: string;
  period_days: number;
  start_date: string;
  end_date: string;
  summary: { total_data_mb: number; total_data_gb: number; avg_daily_mb: number; avg_daily_gb: number };
  daily_usage: Array<{ date: string; data_mb: number; data_gb: number }>;
  by_country: Array<{
    country: string;
    mcc: string;
    data_mb: number;
    data_gb: number;
    operators: Array<{ operator: string; mnc: string; data_mb: number; data_gb: number }>;
  }>;
}

export interface SuspendResult {
  iccid: string;
  action: 'suspend' | 'activate';
  esim_status: 'Disconnected' | 'Active' | (string & {});
}

export interface CancelResult {
  order_reference: string;
  total_esims: number;
  cancelled_esims: number;
  failed_esims: number;
  refunded_amount: number;
  currency: Currency;
  refund_method: 'balance' | 'refund_request' | 'separate' | (string & {});
  balance_credited: boolean;
  partial_cancellation: boolean;
  cancel_results: Array<{ esimId: number; iccid: string; success: boolean; refundAmount?: number; error?: string }>;
}

// ---- Top-ups -------------------------------------------------------------------------------

export interface TopupPackage {
  package_code: string;
  name: string;
  data_amount_gb: number;
  validity_days: number;
  cost: number;
  currency: Currency;
  features: { is_rechargeable: boolean };
  is_unlimited: boolean;
  [extra: string]: unknown;
}

export interface TopupPackagesPage {
  packages: TopupPackage[];
  pagination: Pagination;
}

export interface CreateTopupParams {
  iccid: string;
  packageCode: string;
  quantity?: number;
}

export interface TopupResponse {
  success: true;
  message: string;
  orderReference: string;
  iccid: string;
  packageName: string;
  newBalance: number;
  currency: Currency;
  status: 'completed' | (string & {});
  amount: number;
  profit?: number;
  processing_time_ms?: number;
  esimData?: { newTotalVolumeGB: number; newRemainingVolumeGB: number; expiredTime: string };
}

// ---- Webhooks ------------------------------------------------------------------------------

export type WebhookEventName =
  | 'esim.installed'
  | 'esim.profile.updated'
  | 'esim.status.changed'
  | 'esim.usage.threshold'
  | 'esim.provisioned'
  | 'order.completed'
  | (string & {});

export interface WebhookSettings {
  url: string | null;
  events: WebhookEventName[];
  api_key_name?: string;
  /** Only returned when the URL is (re)configured — store it, it is shown once. */
  secret?: string;
}

export interface WebhookDelivery {
  id: number;
  event: WebhookEventName;
  order_reference: string | null;
  status: 'pending' | 'retrying' | 'delivered' | 'failed' | (string & {});
  attempts: number;
  last_attempt: string | null;
  delivered_at: string | null;
}

export interface GetWebhookResponse {
  success: true;
  webhook: WebhookSettings | null;
  available_events: Array<{ event: WebhookEventName; description: string }>;
  recent_deliveries: WebhookDelivery[];
}

export interface SetWebhookParams {
  webhookUrl: string;
  events?: WebhookEventName[];
}

export interface SetWebhookResponse {
  success: true;
  message: string;
  webhook: WebhookSettings;
  note?: string;
}

/** Fields present on every eSIM webhook event. */
export interface WebhookEsimBase {
  iccid: string;
  esim_id: number;
  package_code: string;
  order_reference?: string | null;
  source: 'es2' | 'usage_threshold' | 'cron' | 'refresh' | 'action' | (string & {});
}

export interface WebhookEventMap {
  'esim.installed': WebhookEsimBase & { eid: string | null; imsi: string | null; installed_at: string };
  'esim.profile.updated': WebhookEsimBase & {
    profile_status: string;
    profile: string | null;
    previous_profile_status: string | null;
    eid: string | null;
    imsi: string | null;
    changed_at: string;
  };
  'esim.status.changed': WebhookEsimBase & {
    old_status: string | null;
    new_status: string;
    changed_at: string;
    expiry_date: string | null;
  };
  'esim.usage.threshold': WebhookEsimBase & {
    threshold_remaining_mb: number | null;
    used_percent: number | null;
    used_gb: number;
    total_gb: number | null;
    remaining_gb: number | null;
    package_id: number | string | null;
    reported_at: string;
  };
  'esim.provisioned': {
    order_reference: string;
    iccid: string;
    qr_code_url?: string;
    lpa_string?: string;
    direct_apple_install_url?: string;
    direct_android_install_url?: string;
    package_name?: string;
  };
  'order.completed': Record<string, unknown>;
}

/**
 * A verified webhook delivery. Discriminated on `event`, so `switch (event.event)` narrows
 * `event.data`. Events added to the API later still parse at runtime; treat an unknown
 * `event` string as "ignore" in your handler.
 */
export type WebhookEvent = {
  [K in keyof WebhookEventMap]: { event: K; timestamp: string; data: WebhookEventMap[K] };
}[keyof WebhookEventMap];
