/**
 * Live CarsXE payloads do not always send ISO strings. Formatters must accept
 * strings, epoch numbers, Date-like objects, and missing values.
 */
export type CarsXETimestamp = string | number | Date | Record<string, unknown>;

export interface CarsXESpecsResponse {
  success: boolean;
  input: {
    key: string;
    vin: string;
  };
  attributes: {
    year: string;
    make: string;
    model: string;
    trim: string;
    style: string;
    made_in: string;
    engine: string;
    transmission: string;
    drivetrain: string;
    city_mileage: string;
    highway_mileage: string;
    fuel_capacity: string;
    overall_length: string;
    overall_width: string;
    overall_height: string;
    wheelbase_length: string;
    curb_weight: string;
    turning_diameter: string;
    standard_seating: string;
    front_headroom?: string;
    rear_headroom?: string;
    front_shoulder_room?: string;
    rear_shoulder_room?: string;
    manufacturer_suggested_retail_price: string;
    invoice_price: string;
    delivery_charges: string;
    interior_trim?: string[];
    exterior_color?: string[];
    [key: string]: any;
  };
  colors: Array<{
    category: string;
    name: string;
  }>;
  equipment: Record<string, string>;
  warranties: Array<{
    type: string;
    miles?: string;
    months?: string;
  }>;
}

export interface CarsXEPlateDecoderResponse {
  success: boolean;
  input: {
    plate: string;
    state: string;
    country: string;
  };
  description: string;
  make: string;
  model: string;
  trim: string;
  vin: string;
  style: string;
  year: string;
  assembly: string;
  fuel_type: string;
  color: string;
  body_style: string;
  engine_size: string;
  drive_type: string;
  transmission: string;
}

export interface CarsXEInternationalVinDecoderResponse {
  success: boolean;
  input: {
    vin: string;
  };
  attributes: {
    vin: string;
    vid: string;
    make: string;
    model: string;
    year: string;
    product_type: string;
    body: string;
    series: string;
    fuel_type: string;
    gears: string;
    emission_standard: string;
    manufacturer: string;
    manufacturer_address: string;
    plant_country: string;
    engine_manufacturer: string;
    avg_co2_emission_g_km: string;
    no_of_axels: string;
    no_of_doors: string;
    no_of_seats: string;
    rear_brakes: string;
    steering_type: string;
    rear_suspension: string;
    front_suspension: string;
    wheel_size: string;
    wheel_size_array: string;
    wheelbase_mm: string;
    wheelbase_array_mm: string;
    height_mm: string;
    length_mm: string;
    width_mm: string;
    track_front_mm: string;
    track_rear_mm: string;
    max_speed_kmh: string;
    max_trunk_capacity_liters: string;
    min_trunk_capacity_liters: string;
    weight_empty_kg: string;
    max_weight_kg: string;
    max_roof_load_kg: string;
    permitted_trailer_load_without_brakes_kg: string;
    abs: string;
    check_digit: string;
    sequential_number: string;
  };
  timestamp?: CarsXETimestamp;
}

export interface CarsXEMarketValueResponse {
  uid?: string;
  input: {
    vin: string;
    state?: string;
    country?: string;
  };
  publish_date?: string;
  data_freq?: string;
  state?: string;
  country?: string;
  uvc?: string;
  group_num?: string;
  model_year?: string;
  make?: string;
  model?: string;
  series?: string;
  style?: string;
  mileage_cat?: string;
  class_code?: string;
  class_name?: string;
  description_score?: string;
  first_values_flag?: boolean;
  risk_score?: string;
  whole_xclean?: any;
  whole_clean?: any;
  whole_avg?: any;
  whole_rough?: any;
  retail_xclean?: any;
  retail_clean?: any;
  retail_avg?: any;
  retail_rough?: any;
  trade_in_clean?: any;
  trade_in_avg?: any;
  trade_in_rough?: any;
  msrp?: string;
  retail_equipped?: any;
}

export interface CarsXEHistoryResponse {
  vin: string;
  success: boolean;
  junkAndSalvageInformation?: any[];
  insuranceInformation?: any[];
  brandsRecordCount?: number;
  brandsInformation?: any[];
  vinChanged?: boolean;
  currentTitleInformation?: any[];
  historyInformation?: any[];
  status?: string;
  error?: { code?: string; message?: string };
}

export interface CarsXEImagesResponse {
  success: boolean;
  error?: string;
  images?: Array<{
    mime: string;
    link: string;
    contextLink?: string;
    height?: number;
    width?: number;
    byteSize?: number;
    thumbnailLink?: string;
    thumbnailHeight?: number;
    thumbnailWidth?: number;
    hostPageDomainFriendlyName?: string;
    accentColor?: string;
    datePublished?: CarsXETimestamp;
  }>;
  query?: Record<string, any>;
}

export interface CarsXERecallsResponse {
  success: boolean;
  input?: {
    key?: string;
    vin: string;
  };
  data?: {
    uuid?: string;
    vin?: string;
    manufacturer?: string;
    model_year?: string;
    make?: string;
    model?: string;
    has_recalls?: boolean;
    recall_count?: number;
    recalls?: Array<{
      recall_date?: string;
      expiration_date?: string | null;
      nhtsa_id?: string;
      manufacturer_id?: string;
      recall_campaign_type?: string;
      recall_name?: string;
      component?: string;
      recall_description?: string;
      risk_description?: string;
      stop_sale?: boolean | null;
      dont_drive?: boolean | null;
      remedy_available?: boolean | null;
      recall_remedy?: string;
      parts_available?: boolean | null;
      labor_hours_min?: string | null;
      labor_hours_max?: string | null;
      recall_status?: string;
    }>;
  };
  timestamp?: CarsXETimestamp;
}

export interface CarsXEVinOcrResponse {
  success: boolean;
  vin?: string;
  box?: {
    xmin: number;
    xmax: number;
    ymin: number;
    ymax: number;
  };
  confidence?: number;
  candidates?: Array<{
    vin: string;
    confidence: number;
    box: {
      xmin: number;
      xmax: number;
      ymin: number;
      ymax: number;
    };
  }>;
  message?: string;
}

export interface CarsXEYearMakeModelResponse {
  bestMatch?: {
    make: string;
    model: string;
    year: number | string;
    name: string;
    base_msrp: number;
    base_invoice: number;
    total_seating: number;
    color: {
      exterior: Array<{ name: string; rgb: string }>;
      interior: Array<{ name: string; rgb: string }>;
    };
    features: {
      standard: Array<{
        category: string;
        features: Array<{ name: string; value: string | null }>;
      }>;
      optional: Array<{
        category: string;
        features: Array<{ name: string; price?: number | null }>;
      }>;
    };
    is_truck: boolean;
    is_electric: boolean;
    is_plugin_electric: boolean;
  };
  trimOptions?: Array<any>;
  success: boolean;
  input: {
    year: string;
    make: string;
    model: string;
    trim?: string;
  };
  timestamp?: CarsXETimestamp;
  message?: string;
}

export interface CarsXEObdCodeResponse {
  success: boolean;
  diagnosis?: string;
  date?: CarsXETimestamp;
  code?: string;
}

export interface CarsXEPlateRecognitionResponse {
  success: boolean;
  message?: string;
  camera_id?: string | null;
  filename?: string;
  processing_time?: number;
  results?: Array<{
    box: {
      xmax: number;
      xmin: number;
      ymax: number;
      ymin: number;
    };
    candidates: Array<{
      plate: string;
      score: number;
    }>;
    dscore?: number;
    plate: string;
    region?: {
      code: string;
      score: number;
    };
    score: number;
    vehicle?: {
      score: number;
      type: string;
    };
  }>;
}

export interface CarsXELienTheftResponse {
  success: boolean;
  input: {
    vin: string;
  };
  timestamp?: CarsXETimestamp;
  year?: number;
  make?: string;
  model?: string;
  type?: string;
  events?: Array<{
    event: string;
    location?: string;
    details_list?: string[];
  }>;
  trim_data?: {
    General?: Record<string, string>;
    "Passive Safety System"?: Record<string, string>;
    Mechanical?: Record<string, string>;
    Exterior?: Record<string, string>;
    Engine?: Record<string, string>;
    Interior?: Record<string, string>;
    [key: string]: Record<string, string> | undefined;
  };
  error?: { code?: string; message?: string };
}

export interface CarsXERecallsYmmResponse {
  success: boolean;
  input?: {
    year?: string;
    make?: string;
    model?: string;
  };
  data?: {
    make?: string;
    model?: string;
    model_year?: string;
    recall_count?: number;
    has_recalls?: boolean;
    recalls?: Array<{
      nhtsa_campaign_number?: string;
      manufacturer?: string;
      park_it?: boolean;
      park_outside?: boolean;
      over_the_air_update?: boolean;
      report_received_date?: string;
      component?: string;
      summary?: string;
      consequence?: string;
      remedy?: string;
      notes?: string | null;
    }>;
  };
  timestamp?: CarsXETimestamp;
  message?: string;
}

export interface CarsXERecallsBatchJob {
  batchId?: string;
  numericBatchId?: number;
  status?: string;
  totalVins?: number;
  processedVins?: number;
  hitCount?: number;
  hitRate?: number;
  createdAt?: CarsXETimestamp;
  updatedAt?: CarsXETimestamp;
  completedAt?: CarsXETimestamp;
  errorMessage?: string | null;
}

export interface CarsXERecallsBatchSubmitResponse {
  success: boolean;
  data?: CarsXERecallsBatchJob;
  message?: string;
}

export interface CarsXERecallsBatchStatusResponse {
  success: boolean;
  data?: CarsXERecallsBatchJob;
  message?: string;
}

export interface CarsXERecallsBatchResultRow {
  vin: string;
  hasRecalls: boolean;
  recallCount: number;
  recalls: Array<Record<string, any>>;
}

export interface CarsXERecallsBatchResultsResponse {
  success: boolean;
  data?: {
    job?: CarsXERecallsBatchJob;
    results?: CarsXERecallsBatchResultRow[];
  };
  message?: string;
}

export interface CarsXEYmmOptionsResponse {
  success: boolean;
  input?: Record<string, any>;
  message?: string;
  years?: Array<string | number>;
  makes?: string[];
  models?: string[];
  variants?: string[];
  trims?: string[];
  modelCount?: number;
}

export interface CarsXETcoVehicle {
  year?: number;
  make?: string;
  model?: string;
  trim?: string | null;
  fuel_type?: string;
  segment?: string;
}

export interface CarsXETcoCostComponent {
  total: number;
  annual_avg: number;
  pct_of_total: number;
  assumptions?: { source?: string; [key: string]: unknown };
}

export interface CarsXETcoBreakdown {
  depreciation?: CarsXETcoCostComponent;
  fuel?: CarsXETcoCostComponent;
  insurance?: CarsXETcoCostComponent;
  maintenance?: CarsXETcoCostComponent;
  registration_fees?: CarsXETcoCostComponent;
}

export interface CarsXETcoResponse {
  success: boolean;
  vehicle?: CarsXETcoVehicle;
  tco_summary?: {
    years: number;
    total_cost: number;
    total_5yr_cost?: number;
    monthly_average: number;
    cost_per_mile: number | null;
    cost_per_km: number | null;
    cost_percentile_vs_segment: number | null;
    interpretation: string | null;
    peer_count: number;
    comparison_basis: string;
  };
  cost_breakdown?: CarsXETcoBreakdown;
  ev_comparison?: {
    vehicle: CarsXETcoVehicle;
    total_cost: number;
    delta_vs_input: number;
    cost_breakdown?: CarsXETcoBreakdown;
  } | null;
  message?: string;
}

export interface CarsXECollateralForecastPoint {
  months: number;
  projected_value: number;
  depreciation_pct: number;
}

export interface CarsXECollateralScoreResult {
  vin?: string;
  vehicle?: {
    year?: number | null;
    make?: string | null;
    model?: string | null;
    trim?: string | null;
  };
  current_values?: {
    retail?: number | null;
    wholesale?: number | null;
    trade_in?: number | null;
    msrp?: number | null;
    confidence?: string;
    publish_date?: string | null;
  };
  depreciation_forecast?: {
    "12_month"?: CarsXECollateralForecastPoint | null;
    "24_month"?: CarsXECollateralForecastPoint | null;
    "36_month"?: CarsXECollateralForecastPoint | null;
    "48_month"?: CarsXECollateralForecastPoint | null;
    at_loan_maturity?: CarsXECollateralForecastPoint | null;
    curve_source?: string | null;
  };
  depreciation_velocity?: {
    percentile_vs_segment?: number | null;
    segment_name?: string | null;
    annual_depreciation_pct?: number | null;
    interpretation?: string | null;
  };
  risk_flags?: {
    salvage_title?: boolean | null;
    flood_damage?: boolean | null;
    lemon_law_buyback?: boolean | null;
    odometer_anomaly?: boolean | null;
    other_title_brands?: string[] | null;
    total_loss_reported?: boolean | null;
    open_recalls_high_severity?: number | null;
    accident_count?: number | null;
    total_flags?: number;
  };
  lending_recommendation?: {
    risk_tier?: string;
    suggested_max_ltv?: number;
    manual_review_recommended?: boolean;
    reasons?: string[];
    rationale?: string;
    confidence?: string;
  };
  data_gaps?: string[];
}

export interface CarsXECollateralScoreResponse extends CarsXECollateralScoreResult {
  success: boolean;
  timestamp?: CarsXETimestamp;
  message?: string;
  retryable?: boolean;
}

export interface CarsXECollateralBatchSubmitResponse {
  success: boolean;
  batch_id?: string;
  status?: string;
  total?: number;
  message?: string;
}

export interface CarsXECollateralBatchItem {
  index: number;
  success: boolean;
  result?: CarsXECollateralScoreResult;
  vin?: string;
  status?: number;
  message?: string;
  retryable?: boolean;
}

export interface CarsXECollateralBatchStatusResponse {
  success: boolean;
  batch_id?: string;
  status?: string;
  total?: number;
  processed?: number;
  succeeded?: number;
  failed?: number;
  created_at?: CarsXETimestamp;
  completed_at?: CarsXETimestamp | null;
  results?: CarsXECollateralBatchItem[];
  message?: string;
}

export interface CarsXEDimensionsResponse {
  success: boolean;
  vehicle?: Record<string, string | number | null>;
  dimensions?: Record<string, number | null>;
  classification?: Record<string, string | number | boolean | null>;
  fuel_and_energy?: {
    ev_specs?: Record<string, string | number | null> | null;
    [key: string]: unknown;
  };
  towing_and_hauling?: Record<string, number | boolean | null>;
  message?: string;
  trim_options?: string[];
}

export interface CarsXERecallCampaign {
  campaign_code?: string;
  recall_class?: string;
  description?: string;
  nhtsa_campaign_number?: string;
  component?: string;
  models?: string;
  model_years?: string;
  confidence?: string;
  matched?: boolean;
  dictionary_version?: number;
}

export interface CarsXERecallCampaignResponse {
  success: boolean;
  input?: { make?: string; code?: string };
  data?: CarsXERecallCampaign;
  timestamp?: CarsXETimestamp;
  message?: string;
}

export interface CarsXERecallCampaignBulkEntry {
  index: number;
  input: { make: string; code: string };
  data: CarsXERecallCampaign;
}

export interface CarsXERecallCampaignsBulkResponse {
  success: boolean;
  matched?: CarsXERecallCampaignBulkEntry[];
  unmatched?: CarsXERecallCampaignBulkEntry[];
  timestamp?: CarsXETimestamp;
  message?: string;
}

/** Watchlist success bodies have no `success` field. Errors have `success: false`. */
export interface CarsXEWatchlistError {
  success?: boolean;
  message?: string;
}

export interface CarsXEWatchlistVehicle {
  year?: number;
  make?: string;
  model?: string;
  trim?: string | null;
}

export interface CarsXEWatchlistRegistration {
  vin: string;
  vehicle?: CarsXEWatchlistVehicle;
  events?: string[];
  value_alert?: {
    interval_days?: number;
    threshold_percent?: number;
    comparison_days?: number;
  };
  webhook_url?: string;
  webhook_secret?: string;
  metadata?: Record<string, unknown>;
  created_at?: CarsXETimestamp;
  webhook_health?: string;
}

export interface CarsXEWatchlistListResponse extends CarsXEWatchlistError {
  registrations?: CarsXEWatchlistRegistration[];
  next_cursor?: string | null;
}

export interface CarsXEWatchlistUnregisterResponse extends CarsXEWatchlistError {
  removed?: number;
}

export interface CarsXEWatchlistDashboardResponse extends CarsXEWatchlistError {
  total_vins_monitored?: number;
  open_recalls?: {
    total_affected_vins: number;
    high_severity: number;
    medium_severity: number;
    low_severity: number;
    remedy_available: number;
    remedy_pending: number;
  };
  value_alerts_30d?: number;
  webhook_health?: string;
}

export interface CarsXEWatchlistTestResponse extends CarsXEWatchlistError {
  event_id?: string;
  delivery_status?: string;
}

export interface CarsXEWatchlistEventLog {
  payload: {
    event_id?: string;
    event_type?: string;
    timestamp?: CarsXETimestamp;
    vin?: string;
    vehicle?: CarsXEWatchlistVehicle;
    data?: Record<string, unknown>;
  };
  delivery_status?: string;
  attempts?: number;
  last_attempt_at?: CarsXETimestamp | null;
  next_attempt_at?: CarsXETimestamp | null;
  http_status?: number | null;
}

export interface CarsXEWatchlistEventsResponse extends CarsXEWatchlistError {
  events?: CarsXEWatchlistEventLog[];
  next_cursor?: string | null;
}
