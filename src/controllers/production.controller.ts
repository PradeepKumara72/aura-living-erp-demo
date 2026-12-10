import { Request, Response } from 'express';
import { ProductionRepository } from '../infrastructure/repositories/production.repository';

const prodRepo = new ProductionRepository();

export class ProductionController {
  getActiveJobs(_req: Request, res: Response) {
    try {
      const jobs = prodRepo.getActiveJobsForProduction();
      res.json({ success: true, data: jobs });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  recordProduction(req: Request, res: Response) {
    try {
      const { po_id, po_item_id, quantity_produced, barcode_serial, notes } = req.body;

      if (!po_id || !po_item_id || !quantity_produced || Number(quantity_produced) <= 0) {
        return res.status(400).json({ success: false, error: 'Job, sofa model, and a valid quantity are required.' });
      }

      const result = prodRepo.recordProduction({
        po_id: Number(po_id),
        po_item_id: Number(po_item_id),
        quantity_produced: Number(quantity_produced),
        barcode_serial: barcode_serial ? String(barcode_serial).trim() : '',
        notes: notes ? String(notes).trim() : ''
      });

      res.status(201).json({ success: true, message: 'Production Output Recorded Successfully', data: result });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  getLogs(req: Request, res: Response) {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const logs = prodRepo.getProductionLogs(search);
      res.json({ success: true, data: logs });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  // GET /api/production/logs/:id
  getLogById(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid log ID.' });
      }

      const log = prodRepo.getProductionLogById(id);
      if (!log) return res.status(404).json({ success: false, error: 'Log not found.' });
      res.json({ success: true, data: log });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  // PUT /api/production/logs/:id
  updateLog(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid log ID.' });
      }

      const { quantity_produced, barcode_serial, notes } = req.body;
      if (!quantity_produced || Number(quantity_produced) <= 0) {
        return res.status(400).json({ success: false, error: 'Valid quantity is required.' });
      }

      prodRepo.updateProductionLog(
        id,
        Number(quantity_produced),
        barcode_serial ? String(barcode_serial).trim() : '',
        notes ? String(notes).trim() : ''
      );
      res.json({ success: true, message: 'Production log updated successfully.' });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  // DELETE /api/production/logs/:id
  deleteLog(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid log ID.' });
      }

      prodRepo.deleteProductionLog(id);
      res.json({ success: true, message: 'Production log deleted and stock adjusted.' });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }
}