/* Response shapes of the eSIMfly Business API v1. Field names match the API exactly. */

/**
 * The account's wallet currency. Prices (`cost`, `amount`, ...) are quoted and charged in it:
 * USD as-is, IQD at the stored rate, EUR / CHF / NOK at the daily charge rate.
 */
export type Currency = 'USD' | 'IQD' | 'EUR' | 'CHF' | 'NOK' | (string & {});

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

/** `localesim` = a single-country plan on a local carrier profile (e.g. Japan, Russia). */
export type PackageType = 'local' | 'localesim' | 'regional' | 'global' | 'enterprise' | (string & {});

/** A voice / SMS allowance: a count, or `'unlimited'`. */
export type Allowance = number | 'unlimited';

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

/**
 * Fair usage policy of an unlimited plan: whether, and when, the speed is reduced.
 *
 * - `{ applies: true, full_speed_gb: 3, period: 'day', speed_after: '1 Mbps' }` — 3 GB a day at
 *   full speed, then 1 Mbps for the rest of the day.
 * - `{ applies: true, full_speed_gb: 25, period: 'plan', speed_after: '512 kbps' }` — 25 GB for
 *   the whole plan at full speed, then 512 kbps.
 * - `{ applies: false, full_speed_gb: null, period: null, speed_after: null }` — truly unlimited,
 *   never slowed down.
 */
export interface FairUsagePolicy {
  applies: boolean;
  /** Full-speed GB before the speed is reduced. `null` when `applies` is false. */
  full_speed_gb: number | null;
  /** `day`: the allowance resets every day. `plan`: one allowance for the whole plan. */
  period: 'day' | 'plan' | (string & {}) | null;
  /** Speed once the allowance is used, e.g. "1 Mbps". `null` when not applicable or not stated. */
  speed_after: string | null;
}

export interface Package {
  /** Opaque — store and send back verbatim. */
  package_code: string;
  name: string;
  region: string;
  type: PackageType;
  data_amount_gb: number;
  /**
   * Validity in days, counted from the moment `activation_policy` says validity starts.
   * `100000` = the plan does not expire.
   */
  validity_days: number;
  /** Your buy price in `currency`. Apply your own margin. */
  cost: number;
  currency: Currency;
  /** The same buy price in USD, before conversion to `currency` (some providers only). */
  cost_usd?: number | null;
  features: { voice_minutes?: Allowance; sms_count?: Allowance; is_rechargeable?: boolean };
  is_unlimited: boolean;
  has_voice?: boolean;
  has_sms?: boolean;
  /**
   * ISO alpha-2 codes covered (eSIMfly-network and phone-line packages). For a local plan with
   * roaming: the home country and every roaming country.
   */
  countries?: string[];
  locationNetworkList?: PackageLocationNetwork[];
  networks?: PackageNetwork[];
  flag_url?: string | null;
  /**
   * When validity starts: `on_first_connection` / `first_use` = when the eSIM first connects to a
   * network; `immediate` = at purchase. Missing when the provider does not say.
   */
  activation_policy?: 'immediate' | 'first_use' | 'on_first_connection' | (string & {});
  /**
   * Personal hotspot / tethering: `true` = allowed, `false` = not supported. Missing when the
   * provider does not say.
   */
  has_hotspot?: boolean;
  /**
   * APN to enter in the phone's mobile data settings if data does not connect by itself (phones
   * normally set it automatically). Missing when the APN is configured automatically.
   */
  apn?: string | null;
  /** Unlimited packages only: the fair usage policy. Missing on limited packages and when none is stated. */
  fair_usage?: FairUsagePolicy | null;
  // Phone-number line extras (UK / EU / Spain / France lines)
  phone_number?: { country?: string; prefix?: string } | null;
  network_carrier?: string | null;
  has_5g?: boolean;
  can_extend?: boolean;
  /** Legacy flag — lines are always sold for one period; use `can_extend` to offer renewals. */
  is_recurring?: boolean;
  data_breakdown?: { uk_data_gb?: number; roaming_data_gb?: number } | null;
  /**
   * Phone-number lines: `data_amount_gb` is the home-country allowance; this is the
   * allowance usable while roaming in `zone` (e.g. "EU", "EU27 + UK").
   */
  roaming?: { data_gb: number; zone: string | null } | null;
  /** The provider's own wording of the voice allowance, e.g. "Unlimited Spain + 1'000 min International". */
  voice_description?: string | null;
  voice_details?: {
    uk_calls_unlimited?: boolean;
    uk_texts_unlimited?: boolean;
    eu_minutes?: Allowance | null;
    eu_texts?: Allowance | null;
    international_minutes?: Allowance | null;
    international_texts?: Allowance | null;
    sms_inbound_only?: boolean;
  } | null;
  // Plan details (some providers; missing = not supplied)
  /** Network generation, e.g. "4G", "5G" or "4G/5G" (5G where available, 4G elsewhere). */
  speed?: string | null;
  /**
   * Country the data breaks out to the internet in — where the eSIM's IP appears to be, e.g.
   * "United Kingdom". Can differ from the country the eSIM is used in.
   */
  breakout_country?: string | null;
  /** ISO alpha-2 code of `breakout_country`, e.g. "GB". */
  breakout_country_code?: string | null;
  /** Day-based plans: high-speed GB per day (e.g. 5 for "5 GB/day"); null when no daily cap is stated. */
  daily_data_gb?: number | null;
  /**
   * Provider-stated restrictions and setup steps in English — show them to your customer
   * before purchase, e.g. "Hotspot / tethering is not supported".
   */
  notes?: string[];
  [extra: string]: unknown;
}

export interface ListPackagesParams {
  search?: string;
  /** `local` includes `localesim` (Local eSIMs); `localesim` returns only those. */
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
  /** Whole number 1–10. Default 1. */
  quantity?: number;
  /**
   * Your own unique id for this purchase (max 200 chars). A retry with the same key returns the
   * original order instead of charging again. Strongly recommended.
   */
  idempotencyKey?: string;
  /**
   * @deprecated Ignored since 0.4.0 — phone-number lines are always sold for one period. Extend
   * them with `esims.renew()`, or pass `autoRenew: true` to renew every month from your balance.
   */
  recurring?: boolean;
  /**
   * Phone-number packages (`can_extend: true`) only: renew the line every month from your balance,
   * shortly before it runs out. Can be changed later with `esims.setAutoRenew()`.
   */
  autoRenew?: boolean;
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
  /** The line's phone number, for phone-number packages that return it at order time. */
  phoneNumber?: string | null;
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
  directAndroidInstallUrl?: string;
  paymentMethod?: 'balance';
  status: 'completed' | 'pending_details' | (string & {});
  /** Total charged, in `currency`. */
  amount: number;
  profit?: number;
  final_price?: number;
  /** eSIMs actually provisioned (and charged for). Lower than `requestedQuantity` on a partial fill. */
  quantity?: number;
  /** eSIMs asked for. */
  requestedQuantity?: number;
  /** Set on partial fills and on orders still being provisioned. */
  note?: string;
  /** Asynchronously provisioned packages: the per-order callback URL, if given. */
  callbackUrl?: string | null;
  /** Only when the order asked for `autoRenew`: whether monthly auto-renew was switched on. */
  autoRenew?: boolean;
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
  /**
   * 6-digit installation ePIN that some eSIMs ask for on the phone while installing — give it
   * to your customer together with the QR code. Null when the eSIM needs none.
   */
  install_pin?: string | null;
  /**
   * SIM PIN delivered with the eSIM (some eSIMs only), entered if the phone asks for a SIM PIN.
   * Phone-number lines carry PIN / PUK / PIN2 / PUK2 instead: read them with `esims.simCodes()`.
   */
  sim_pin?: string | null;
  /**
   * APN to enter in the phone's mobile data settings if data does not connect by itself (phones
   * normally set it automatically). `null` = configured automatically.
   */
  apn?: string | null;
  /** Personal hotspot / tethering: `true` = allowed, `false` = not supported, `null` = not known. */
  has_hotspot?: boolean | null;
  /** Country the data breaks out to the internet in (where the eSIM's IP appears to be). */
  breakout_country?: string | null;
  /** ISO alpha-2 code of `breakout_country`. */
  breakout_country_code?: string | null;
  /** Unlimited eSIMs: the fair usage policy, as on the package. `null` on limited eSIMs or when none is stated. */
  fair_usage?: FairUsagePolicy | null;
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

/**
 * SIM lock codes of a phone-number line, read live from the provider (eSIMfly never stores
 * them). The phone asks for the PIN only if SIM PIN is switched on; after 3 wrong PINs the SIM
 * locks and asks for the PUK. Every field is `null` when the provider has no such code.
 */
export interface SimCodes {
  iccid: string;
  pin: string | null;
  puk: string | null;
  pin2: string | null;
  puk2: string | null;
  /** 6-digit ePIN some eSIMs ask for WHILE INSTALLING — not a SIM PIN. */
  install_pin: string | null;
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

// ---- Phone-number lines: renew / replace / auto-renew ---------------------------------------

/** Price and eligibility of one renewal (`esims.renewQuote()`) — nothing is charged. */
export interface RenewQuote {
  iccid: string;
  esimId: number;
  renewable: boolean;
  /** Why it cannot be renewed right now, when `renewable` is false. */
  reason: string | null;
  /** Price of one period, in `currency` (your balance currency). */
  price: number;
  currency: Currency;
  /** Days one renewal adds. */
  days: number;
  expiresAt: string | null;
  /** A paid renewal of this line is already being completed. */
  pendingRenewal: boolean;
  /** Fewest periods one `renew()` call buys (1). */
  minMonths?: number;
  /** Most periods one `renew()` call may buy: 12 on lines that renew by the month, 1 on the others. */
  maxMonths?: number;
}

export interface RenewParams {
  /** Your own unique id for this renewal. A retry with the same key returns the first renewal. */
  idempotencyKey?: string;
  /**
   * Periods to buy in one call, from `minMonths` to the quote's `maxMonths` (default 1). Charged
   * as `price` x months. Lines with `maxMonths: 1` reject anything else with `INVALID_MONTHS`.
   */
  months?: number;
}

export interface RenewResult {
  /**
   * `completed`: the line was extended (`newExpiryDate` set). `processing`: you were charged and the
   * extension is being completed by eSIMfly — the new expiry appears on the eSIM once done.
   */
  status: 'completed' | 'processing';
  iccid: string;
  esimId: number;
  renewalReference: string;
  orderId: number;
  newExpiryDate: string | null;
  amount: number;
  currency: Currency;
  /** Periods bought by this renewal. */
  months?: number;
  /** True when this is the replay of an earlier renewal with the same idempotency key. */
  duplicate: boolean;
}

export interface ReplaceEligibility {
  iccid: string;
  esimId: number;
  replaceable: boolean;
  reason: string | null;
  /** End of the 3-day window. */
  availableUntil: string | null;
}

export interface ReplaceParams {
  /** Why the number is unusable (stored for support), e.g. "linked to another WhatsApp account". */
  reason?: string;
}

/** The new line after `esims.replace()` — install it; the previous eSIM no longer works. */
export interface ReplaceResult {
  previous: { iccid: string; esimId: number; phoneNumber: string | null };
  esim: {
    iccid: string;
    esimId: number;
    phoneNumber: string | null;
    activationCode: string | null;
    qrCodeUrl: string | null;
    appleInstallUrl: string | null;
    androidInstallUrl: string | null;
    expiresAt: string | null;
  };
  /** True when this replacement had already happened — the same new line is returned. */
  duplicate: boolean;
}

export interface AutoRenewState {
  iccid: string;
  esimId: number;
  /** What happens: true = the line renews every month from your balance. */
  autoRenew: boolean;
  /** Set for this line; null = it follows `accountDefault`. */
  lineSetting: boolean | null;
  accountDefault: boolean;
  expiresAt: string | null;
  /** From when the next renewal is attempted (2 days before expiry); null when off. */
  nextRenewalFrom: string | null;
  /** `renewed` · `pending` · `insufficient_balance` · `not_renewable` · `error`. */
  lastResult: string | null;
  lastAttemptAt: string | null;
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
  /** Accepted for compatibility; a top-up always applies (and charges for) exactly one package. */
  quantity?: number;
  /**
   * Your own unique id for this top-up (max 200 chars). A retry with the same key returns the
   * original top-up instead of applying and charging it again. Strongly recommended.
   */
  idempotencyKey?: string;
}

export interface TopupResponse {
  success: true;
  message: string;
  orderReference: string;
  iccid: string;
  /** null only on a `duplicate` replay whose original order row could not be read. */
  packageName: string | null;
  /** Not included on a `duplicate` replay — call `balance.get()` if you need it then. */
  newBalance?: number;
  currency: Currency;
  status: 'completed' | (string & {});
  /** null only on a `duplicate` replay whose original order row could not be read. */
  amount: number | null;
  profit?: number;
  processing_time_ms?: number;
  esimData?: { newTotalVolumeGB: number | null; newRemainingVolumeGB: number | null; expiredTime: string | null };
  /** True when this response is the replay of an earlier top-up with the same idempotency key. */
  duplicate?: boolean;
}

/**
 * A top-up's status. Completed top-ups carry the order fields; one still being processed
 * comes back with only `orderReference`, `status`, `details` and `created_at`.
 */
export interface TopupStatus {
  orderReference: string;
  status: string;
  id?: number;
  packageName?: string;
  packageCode?: string;
  amount?: number;
  finalPrice?: number | null;
  orderDate?: string | null;
  paymentMethod?: string | null;
  paymentStatus?: string | null;
  /** In-progress top-ups: `status`, and when known `message`, `esim_id`, `topup_order_id`. */
  details?: Record<string, unknown> | null;
  created_at?: string;
}

export interface TopupStatusResponse {
  success: true;
  order: TopupStatus;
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
