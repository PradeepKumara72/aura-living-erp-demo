export interface DeliveryNoteItemInput {
  po_item_id: number;
  quantity: number;
}

export interface CreateDeliveryNoteInput {
  dn_number: string;
  po_id: number;
  delivery_date: string;
  delivery_address: string;
  vehicle_no?: string;
  invoice_no?: string;
  items: DeliveryNoteItemInput[];
}

export interface DeliveryNoteSummary {
  id: number;
  dn_number: string;
  job_no: string;
  po_no: string;
  ho_po_no: string;
  customer_name: string;
  delivery_date: string;
  delivery_address: string;
  vehicle_no: string;
  invoice_no: string;
  total_sofas: number;
  items: {
    item_id: number;
    item_code: string;
    description: string;
    quantity: number;
  }[];
}