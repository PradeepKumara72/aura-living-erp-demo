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
      const rawEntries = Array.isArray(req.body.entries) ? req.body.entries : [req.body];

      const validEntries = rawEntries
        .filter((e: any) => e && e.po_id && e.po_item_id && Number(e.quantity_produced) > 0)
        .map((e: any) => ({
          po_id: Number(e.po_id),
          po_item_id: Number(e.po_item_id),
          quantity_produced: Number(e.quantity_produced),
          barcode_serial: e.barcode_serial ? String(e.barcode_serial) : '',
          notes: e.notes ? String(e.notes) : ''
        }));

      if (validEntries.length === 0) {
        return res.status(400).json({ success: false, error: 'Please enter at least one valid production row.' });
      }

      const result = prodRepo.recordProductionBatch(validEntries);
      res.status(201).json({
        success: true,
        message: `Recorded ${result.total_units} Sofa(s) across ${result.count} production row(s)!`,
        data: result
      });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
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

  getLogById(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid production log ID.' });
      }
      const log = prodRepo.getProductionLogById(id);
      if (!log) return res.status(404).json({ success: false, error: 'Production log not found.' });
      res.json({ success: true, data: log });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  updateLog(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid production log ID.' });
      }
      const { quantity_produced, barcode_serial, notes } = req.body;
      if (!quantity_produced || Number(quantity_produced) <= 0) {
        return res.status(400).json({ success: false, error: 'Quantity produced must be greater than 0.' });
      }

      prodRepo.updateProductionLog(id, Number(quantity_produced), String(barcode_serial || ''), String(notes || ''));
      res.json({ success: true, message: 'Production log updated.' });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  deleteLog(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid production log ID.' });
      }

      prodRepo.deleteProductionLog(id);
      res.json({ success: true, message: 'Production log deleted.' });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }
}