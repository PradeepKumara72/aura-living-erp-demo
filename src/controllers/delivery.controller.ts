import { Request, Response } from 'express';
import { DeliveryRepository } from '../infrastructure/repositories/delivery.repository';

const deliveryRepo = new DeliveryRepository();

export class DeliveryController {
  getReadyJobs(_req: Request, res: Response) {
    try {
      const jobs = deliveryRepo.getJobsReadyForDispatch();
      res.json({ success: true, data: jobs });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  createDeliveryNote(req: Request, res: Response) {
    try {
      const { dn_number, po_id, delivery_date, delivery_address, vehicle_no, invoice_no, items } = req.body;

      if (!dn_number || !po_id || !delivery_date || !delivery_address || !items || items.length === 0) {
        return res.status(400).json({ success: false, error: 'Missing required delivery note details or dispatch items.' });
      }

      const result = deliveryRepo.createDeliveryNote({
        dn_number: String(dn_number),
        po_id: Number(po_id),
        delivery_date: String(delivery_date),
        delivery_address: String(delivery_address),
        vehicle_no: vehicle_no ? String(vehicle_no) : '',
        invoice_no: invoice_no ? String(invoice_no) : '',
        items
      });

      res.status(201).json({ success: true, message: 'Delivery Note Created & Stock Dispatched!', data: result });
    } catch (error: any) {
      const msg = error.message.includes('UNIQUE') ? 'Delivery Note Number already exists.' : error.message;
      res.status(400).json({ success: false, error: msg });
    }
  }

  updateDeliveryNote(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid delivery note ID.' });
      }

      const { dn_number, delivery_date, delivery_address, vehicle_no, invoice_no, items } = req.body;
      if (!dn_number || !delivery_date || !delivery_address || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, error: 'Missing required delivery note details or items.' });
      }

      deliveryRepo.updateDeliveryNote(id, {
        dn_number: String(dn_number),
        delivery_date: String(delivery_date),
        delivery_address: String(delivery_address),
        vehicle_no: vehicle_no ? String(vehicle_no) : '',
        invoice_no: invoice_no ? String(invoice_no) : '',
        items
      });

      res.json({ success: true, message: 'Delivery Note updated successfully.' });
    } catch (error: any) {
      const msg = error.message.includes('UNIQUE') ? 'Delivery Note Number already exists.' : error.message;
      res.status(400).json({ success: false, error: msg });
    }
  }

  deleteDeliveryNote(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid delivery note ID.' });
      }

      deliveryRepo.deleteDeliveryNote(id);
      res.json({ success: true, message: 'Delivery Note deleted & ready stock restored.' });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  getDeliveryNotes(req: Request, res: Response) {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const month = typeof req.query.month === 'string' ? req.query.month : '';
      const notes = deliveryRepo.getDeliveryNotes(search, month);
      res.json({ success: true, data: notes });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  getDeliveryNoteDetails(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid delivery note ID.' });
      }

      const note = deliveryRepo.getDeliveryNoteById(id);
      if (!note) {
        return res.status(404).json({ success: false, error: 'Delivery note not found.' });
      }
      res.json({ success: true, data: note });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }
}