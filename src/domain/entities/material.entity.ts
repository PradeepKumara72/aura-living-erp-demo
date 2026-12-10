export interface RawMaterial {
  id: number;
  name: string;
  description: string;
  unit: string;
  current_stock: number;
  is_active: number;
}

export interface StockInItemInput {
  material_id: number;
  quantity: number;
  unit_price: number;
}

export interface CreateMaterialInvoiceInput {
  supplier_name: string;
  invoice_no: string;
  invoice_date: string;
  items: StockInItemInput[];
}

export interface MaterialInvoiceSummary {
  id: number;
  supplier_name: string;
  invoice_no: string;
  invoice_date: string;
  total_amount: number;
  created_at: string;
  items: {
    item_id: number;
    material_name: string;
    material_description: string;
    unit: string;
    quantity: number;
    unit_price: number;
    total_price: number;
  }[];
}