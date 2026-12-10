import { Request, Response } from 'express';
import { OrderRepository } from '../infrastructure/repositories/order.repository';

const orderRepo = new OrderRepository();

export class OrderController {
  getCatalog(_req: Request, res: Response) {
    try {
      const catalogs = orderRepo.getActiveSofaModels();
      const allCatalogs = orderRepo.getAllSofaModels();
      const customers = orderRepo.getAllCustomers();
      res.json({ success: true, data: { catalogs, allCatalogs, customers } });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  addSofaModel(req: Request, res: Response) {
    try {
      const { item_code, description } = req.body;
      if (!item_code || !description) {
        return res.status(400).json({ success: false, error: 'Item code and description are required.' });
      }
      const model = orderRepo.createSofaModel(
        String(item_code).trim(),
        String(description).trim()
      );
      res.status(201).json({ success: true, message: 'Sofa Model Added Successfully', data: model });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message.includes('UNIQUE') ? 'Item code already exists.' : error.message });
    }
  }

  deleteSofaModel(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid sofa model ID.' });
      }

      const result = orderRepo.deleteSofaModel(id);
      res.json({ 
        success: true, 
        message: result.action === 'DELETED' 
          ? 'Sofa model deleted permanently.' 
          : 'Sofa model is linked to existing orders. It has been safely archived.' 
      });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  addCustomer(req: Request, res: Response) {
    try {
      const { name, address, phone } = req.body;
      if (!name || String(name).trim() === '') {
        return res.status(400).json({ success: false, error: 'Customer / Company Name is required.' });
      }
      const newCustomer = orderRepo.createCustomer(
        String(name).trim(),
        address ? String(address).trim() : '',
        phone ? String(phone).trim() : ''
      );
      res.status(201).json({ success: true, message: 'Customer Added Successfully', data: newCustomer });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  createJob(req: Request, res: Response) {
    try {
      const { po_no, ho_po_no, customer_id, order_date, delivery_date, delivery_location, items } = req.body;

      if (!po_no || !customer_id || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, error: 'Missing required PO fields or item rows.' });
      }

      const result = orderRepo.createPurchaseOrder({
        po_no: String(po_no).trim(),
        ho_po_no: ho_po_no ? String(ho_po_no).trim() : '',
        customer_id: Number(customer_id),
        order_date: String(order_date),
        delivery_date: String(delivery_date),
        delivery_location: delivery_location ? String(delivery_location).trim() : '',
        items
      });

      res.status(201).json({ success: true, message: 'Job Created Successfully', data: result });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  updateJob(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid purchase order ID.' });
      }

      const { po_no, ho_po_no, customer_id, order_date, delivery_date, delivery_location, items } = req.body;

      if (!po_no || !customer_id || !order_date || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, error: 'Missing required PO fields or item rows.' });
      }

      orderRepo.updatePurchaseOrder(id, {
        po_no: String(po_no).trim(),
        ho_po_no: ho_po_no ? String(ho_po_no).trim() : '',
        customer_id: Number(customer_id),
        order_date: String(order_date),
        delivery_date: delivery_date ? String(delivery_date) : '',
        delivery_location: delivery_location ? String(delivery_location).trim() : '',
        items
      });

      res.json({ success: true, message: 'Purchase Order updated successfully.' });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  deleteJob(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid purchase order ID.' });
      }

      orderRepo.deletePurchaseOrder(id);
      res.json({ success: true, message: 'Purchase Order deleted permanently.' });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message });
    }
  }

  cancelJob(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid job ID.' });
      }

      orderRepo.cancelJob(id);
      res.json({ success: true, message: 'Job has been marked as CANCELLED.' });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  resetDemoTransactions(req: Request, res: Response) {
    try {
      const { confirmToken } = req.body;
      if (confirmToken !== 'RESET') {
        return res.status(400).json({
          success: false,
          error: 'Security confirmation failed. Please type RESET to confirm.'
        });
      }

      orderRepo.clearAllTransactionsPreserveCatalogs();
      res.json({
        success: true,
        message: 'All transaction data cleared. Sofa Models and Raw Materials catalogs preserved.'
      });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  getOrdersHistory(req: Request, res: Response) {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const month = typeof req.query.month === 'string' ? req.query.month : '';
      const orders = orderRepo.getFilteredPurchaseOrders(search, month);
      res.json({ success: true, data: orders });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  getOrderDetails(req: Request, res: Response) {
    try {
      const id = Number.parseInt(String(req.params.id), 10);
      if (Number.isNaN(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid purchase order ID.' });
      }

      const order = orderRepo.getPurchaseOrderById(id);
      if (!order) {
        return res.status(404).json({ success: false, error: 'Purchase Order not found.' });
      }
      res.json({ success: true, data: order });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  getJobs(req: Request, res: Response) {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      const jobs = orderRepo.getAllJobsWithProgress(status);
      res.json({ success: true, data: jobs });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  }
}