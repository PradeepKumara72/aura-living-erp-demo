import { Request, Response } from 'express';
import { IssueRepository } from '../infrastructure/repositories/issue.repository';

const issueRepo = new IssueRepository();

export class IssueController {
  getLotRef(req: Request, res: Response) {
    try {
      const poItemId = Number.parseInt(String(req.params.po_item_id), 10);
      if (Number.isNaN(poItemId) || poItemId <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid PO item ID.' });
      }
      const lotRef = issueRepo.getNextLotReference(poItemId);
      res.json({ success: true, data: { lot_ref: lotRef } });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  createIssue(req: Request, res: Response) {
    try {
      const { po_id, po_item_id, worker_name, lot_batch_ref, issue_date, items } = req.body;
      if (!po_id || !po_item_id || !worker_name || !lot_batch_ref || !issue_date || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, error: 'All SIN fields and material items are required.' });
      }

      const result = issueRepo.createStoreIssue({
        po_id: Number(po_id),
        po_item_id: Number(po_item_id),
        worker_name: String(worker_name),
        lot_batch_ref: String(lot_batch_ref),
        issue_date: String(issue_date),
        items
      });

      res.status(201).json({ success: true, message: 'Materials Issued & Stock Deducted!', data: result });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  updateIssue(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid Store Issue Note ID.' });
      }

      const { po_id, po_item_id, worker_name, lot_batch_ref, issue_date, items } = req.body;
      if (!po_id || !po_item_id || !worker_name || !lot_batch_ref || !issue_date || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, error: 'All SIN fields and material items are required.' });
      }

      issueRepo.updateStoreIssue(id, {
        po_id: Number(po_id),
        po_item_id: Number(po_item_id),
        worker_name: String(worker_name),
        lot_batch_ref: String(lot_batch_ref),
        issue_date: String(issue_date),
        items
      });

      res.json({ success: true, message: 'Store Issue Note updated & stock balances recalculated.' });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  deleteIssue(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid Store Issue Note ID.' });
      }

      issueRepo.deleteStoreIssue(id);
      res.json({ success: true, message: 'Store Issue Note deleted & issued materials returned to stock.' });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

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

  getDetails(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid Store Issue Note ID.' });
      }

      const issue = issueRepo.getStoreIssueById(id);
      if (!issue) {
        return res.status(404).json({ success: false, error: 'Store Issue Note not found.' });
      }
      res.json({ success: true, data: issue });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }
}