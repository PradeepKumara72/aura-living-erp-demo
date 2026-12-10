import { Request, Response } from 'express';
import { IssueRepository } from '../infrastructure/repositories/issue.repository';

const issueRepo = new IssueRepository();

export class IssueController {
  // GET /api/issues/lot-ref/:po_item_id
  getLotRef(req: Request, res: Response) {
    try {
      const po_item_id = Number.parseInt(String(req.params.po_item_id), 10);
      if (Number.isNaN(po_item_id) || po_item_id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid PO item ID.' });
      }

      const lot_ref = issueRepo.getNextLotReference(po_item_id);
      res.json({ success: true, data: { lot_ref } });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  // POST /api/issues/create
  createIssue(req: Request, res: Response) {
    try {
      const { po_id, po_item_id, worker_name, lot_batch_ref, issue_date, items } = req.body;

      if (!po_id || !po_item_id || !worker_name || !lot_batch_ref || !issue_date || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, error: 'All issue header fields and items are required.' });
      }

      const result = issueRepo.createStoreIssue({
        po_id: Number(po_id),
        po_item_id: Number(po_item_id),
        worker_name: String(worker_name).trim(),
        lot_batch_ref: String(lot_batch_ref).trim(),
        issue_date: String(issue_date),
        items
      });

      res.status(201).json({ success: true, message: 'Materials Issued Successfully', data: result });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  // GET /api/issues/history
  getHistory(req: Request, res: Response) {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const month = typeof req.query.month === 'string' ? req.query.month : '';
      const issues = issueRepo.getStoreIssues(search, month);
      res.json({ success: true, data: issues });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  // GET /api/issues/details/:id
  getDetails(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid issue note ID.' });
      }

      const issue = issueRepo.getStoreIssueById(id);
      if (!issue) return res.status(404).json({ success: false, error: 'Issue note not found.' });
      res.json({ success: true, data: issue });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }
}