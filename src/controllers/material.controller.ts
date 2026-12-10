import { Request, Response } from 'express';
import { MaterialRepository } from '../infrastructure/repositories/material.repository';

const materialRepo = new MaterialRepository();

export class MaterialController {
  getCatalog(_req: Request, res: Response) {
    try {
      const materials = materialRepo.getActiveMaterials();
      const allMaterials = materialRepo.getAllMaterials();
      const suppliers = materialRepo.getAllSuppliers();
      res.json({ success: true, data: { materials, allMaterials, suppliers } });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  addMaterial(req: Request, res: Response) {
    try {
      const { name, description, unit } = req.body;
      if (!name || !description || !unit) {
        return res.status(400).json({ success: false, error: 'Name, description, and unit are required.' });
      }
      const material = materialRepo.createMaterial(
        String(name).trim(),
        String(description).trim(),
        String(unit).trim()
      );
      res.status(201).json({ success: true, message: 'Raw Material Added to Catalog', data: material });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  deleteMaterial(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid material ID.' });
      }

      const result = materialRepo.deleteMaterial(id);
      res.json({ 
        success: true, 
        message: result.action === 'DELETED' 
          ? 'Raw material deleted permanently.' 
          : 'Material is used in past invoices. It has been safely archived from new entries.' 
      });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  createStockIn(req: Request, res: Response) {
    try {
      const { supplier_name, invoice_no, invoice_date, items } = req.body;
      if (!supplier_name || !invoice_no || !invoice_date || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, error: 'Supplier, invoice number, date, and items are required.' });
      }

      const result = materialRepo.createStockInInvoice({
        supplier_name: String(supplier_name),
        invoice_no: String(invoice_no),
        invoice_date: String(invoice_date),
        items
      });

      res.status(201).json({ success: true, message: 'Stock In Invoice Saved & Stock Updated!', data: result });
    } catch (error: any) {
      const msg = error.message.includes('UNIQUE') ? 'Supplier Invoice Number already exists.' : error.message;
      res.status(400).json({ success: false, error: msg });
    }
  }

  updateStockIn(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid invoice ID.' });
      }

      const { supplier_name, invoice_no, invoice_date, items } = req.body;
      if (!supplier_name || !invoice_no || !invoice_date || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, error: 'Supplier, invoice number, date, and items are required.' });
      }

      materialRepo.updateStockInInvoice(id, {
        supplier_name: String(supplier_name),
        invoice_no: String(invoice_no),
        invoice_date: String(invoice_date),
        items
      });

      res.json({ success: true, message: 'Supplier Invoice updated & stock balances recalculated.' });
    } catch (error: any) {
      const msg = error.message.includes('UNIQUE') ? 'Supplier Invoice Number already exists.' : error.message;
      res.status(400).json({ success: false, error: msg });
    }
  }

  deleteStockIn(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid invoice ID.' });
      }

      materialRepo.deleteStockInInvoice(id);
      res.json({ success: true, message: 'Supplier Invoice deleted & stock balances updated.' });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  getInvoices(req: Request, res: Response) {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const month = typeof req.query.month === 'string' ? req.query.month : '';
      const invoices = materialRepo.getInvoices(search, month);
      res.json({ success: true, data: invoices });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  getInvoiceDetails(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid invoice ID.' });
      }

      const invoice = materialRepo.getInvoiceById(id);
      if (!invoice) {
        return res.status(404).json({ success: false, error: 'Invoice not found.' });
      }
      res.json({ success: true, data: invoice });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }
}