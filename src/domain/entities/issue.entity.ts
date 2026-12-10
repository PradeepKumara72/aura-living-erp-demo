export interface StoreIssueItemInput {
  material_id: number;
  quantity: number;
}

export interface CreateStoreIssueInput {
  po_id: number;
  po_item_id: number;
  worker_name: string;
  lot_batch_ref: string;
  issue_date: string;
  items: StoreIssueItemInput[];
}

export interface StoreIssueSummary {
  id: number;
  sin_number: string;
  job_no: string;
  po_no: string;
  customer_name: string;
  item_code: string;
  sofa_description: string;
  worker_name: string;
  lot_batch_ref: string;
  issue_date: string;
  items: {
    item_id: number;
    material_name: string;
    material_description: string;
    unit: string;
    quantity: number;
  }[];
}