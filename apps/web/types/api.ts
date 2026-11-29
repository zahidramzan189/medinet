export type Role = "customer" | "pharmacist" | "admin" | "delivery" | "analyst";

export interface Profile {
  date_of_birth?: string | null; gender?: string | null; address_line?: string | null; city?: string | null; province?: string | null;
  latitude?: number | null; longitude?: number | null; avatar_url?: string | null; notification_email: boolean; notification_sms: boolean;
}
export interface User {
  id: number; email: string; full_name: string; phone: string | null; role: Role; status: string;
  email_verified: boolean; profile_completed: boolean; profile: Profile | null;
}
export interface RegisterResult extends User { email_sent: boolean; email_notice: string; dev_verify_url: string | null }
export interface EmailStatus { message: string; email_sent: boolean; dev_verify_url: string | null }
export interface TokenResponse { access_token: string; expires_in: number; user: User }
export interface Page<T> { items: T[]; total: number; page: number; page_size: number }

export interface Pharmacy {
  id: number; name: string; license_number: string; pharmacist_in_charge: string; phone: string; email: string | null;
  address_line: string; city: string; province: string; latitude: number; longitude: number; opening_hours: string | null;
  is_24_hours: boolean; offers_delivery: boolean; status: string; status_reason: string | null; verified_at: string | null;
  image_url: string | null; is_sample_data: boolean; distance_km: number | null; rating: number | null;
}
export interface Category { id: number; name: string; slug: string; description: string | null; icon: string | null }
export interface Medicine {
  id: number; brand_name: string; generic_name: string; strength: string; dosage_form: string; pack_size: string | null;
  manufacturer: { id: number; name: string; country: string | null }; category: Category | null; drap_registration_no: string | null;
  requires_prescription: boolean; is_controlled: boolean; reference_price: number | null; description: string | null;
  image_url: string | null; image_is_illustrative: boolean; is_verified: boolean; ingredients: { name: string; amount: string | null }[];
}
export interface Offer {
  inventory_id: number; pharmacy: Pharmacy; price: number; available_quantity: number; stock_status: StockStatus;
  last_stock_update_at: string; distance_km: number | null;
}
export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";
export interface SearchResult { medicine: Medicine; match_score: number; match_reason: string; offers: Offer[]; min_price: number | null; pharmacies_in_stock: number }
export interface SearchResponse { query: string; normalized_query: string; did_you_mean: string | null; results: SearchResult[]; total: number }

export interface Batch {
  id: number; batch_number: string; manufacture_date: string | null; expiry_date: string; quantity: number;
  cost_price: number | null; supplier: string | null; is_expired: boolean; days_to_expiry: number | null;
}
export interface InventoryItem {
  id: number; pharmacy_id: number; medicine: Medicine; quantity_on_hand: number; reserved_quantity: number; available_quantity: number;
  stock_status: StockStatus; price: number; low_stock_threshold: number; is_published: boolean; last_stock_update_at: string;
  nearest_expiry: string | null; batches: Batch[];
}
export interface StockTransaction {
  id: number; user_id: number | null; pharmacy_id: number; medicine_id: number; inventory_id: number; batch_id: number | null;
  reservation_id: number | null; previous_quantity: number; new_quantity: number; change: number; reason: string; note: string | null;
  created_at: string; medicine_name: string | null; user_name: string | null;
}
export type ReservationStatus = "pending" | "confirmed" | "rejected" | "cancelled" | "ready_for_collection" | "collected" | "expired";
export interface Reservation {
  id: number; code: string; customer_id: number; customer_name: string | null; pharmacy: Pharmacy; status: ReservationStatus;
  fulfilment: "pickup" | "delivery"; delivery_address: string | null; customer_note: string | null; pharmacist_note: string | null;
  requires_prescription: boolean; prescription_uploaded: boolean; prescription_verified_at: string | null; total_amount: number;
  expires_at: string | null; confirmed_at: string | null; ready_at: string | null; collected_at: string | null; cancelled_at: string | null;
  created_at: string; items: { id: number; inventory_id: number; medicine_id: number; medicine_name: string; quantity: number; unit_price: number }[];
  events: { from_status: string | null; to_status: string; note: string | null; created_at: string }[];
}
export interface Notification { id: number; kind: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string }
export interface Delivery {
  id: number; reservation_id: number; reservation_code: string | null; courier_id: number; status: string; dropoff_address: string;
  notes: string | null; picked_up_at: string | null; delivered_at: string | null; failure_reason: string | null; created_at: string;
  pharmacy_name: string | null; pharmacy_address: string | null; customer_name: string | null;
}
export interface Complaint { id: number; user_id: number; pharmacy_id: number | null; reservation_id: number | null; category: string; subject: string; message: string; status: string; admin_response: string | null; created_at: string }
export interface AuditLog { id: number; actor_id: number | null; action: string; entity_type: string; entity_id: string | null; details: Record<string, unknown> | null; ip_address: string | null; created_at: string }
export interface Anomaly { id: number; pharmacy_id: number; medicine_id: number | null; stock_transaction_id: number | null; rule: string; score: number; explanation: string; review_status: string; review_note: string | null; created_at: string }
export interface DocumentInfo { id: number; doc_type: string; original_name: string; mime_type: string; size_bytes: number; review_status: string; review_note: string | null; created_at: string }
