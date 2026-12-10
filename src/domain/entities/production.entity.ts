export interface ProductionEntryInput {
  po_id: number;
  po_item_id: number;
  quantity_produced: number;
  barcode_serial?: string;
  notes?: string;
}

export interface ProductionLogSummary {
  id: number;
  job_no: string;
  po_no: string;
  customer_name: string;
  item_code: string;
  description: string;
  barcode_serial: string;
  quantity_produced: number;
  entry_date: string;
  notes: string;
}

export interface ActiveJobOption {
  id: number;
  job_no: string;
  po_no: string;
  customer_name: string;
  items: {
    po_item_id: number;
    sofa_model_id: number;
    item_code: string;
    description: string;
    ordered_qty: number;
    produced_qty: number;
    balance_to_produce: number;
  }[];
}