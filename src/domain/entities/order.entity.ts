export interface SofaModel {
  id: number;
  item_code: string;
  description: string;
  is_active: number;
}

export interface Customer {
  id: number;
  name: string;
  address?: string;
  phone?: string;
}

export interface POItemInput {
  sofa_model_id: number;
  ordered_qty: number;
  unit_price: number;
}

export interface CreatePOInput {
  po_no: string;
  ho_po_no?: string;
  customer_id: number;
  order_date: string;
  delivery_date?: string;
  delivery_location?: string;
  items: POItemInput[];
}

export interface JobTrackingSummary {
  job_id: number;
  job_no: string;
  po_no: string;
  ho_po_no: string;
  customer_name: string;
  order_date: string;
  status: string;
  items: {
    item_id: number;
    item_code: string;
    description: string;
    ordered_qty: number;
    produced_qty: number;
    delivered_qty: number;
    balance_to_produce: number;
    balance_to_deliver: number;
    unit_price: number;
    total_value: number;
  }[];
}