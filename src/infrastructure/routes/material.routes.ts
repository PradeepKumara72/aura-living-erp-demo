import { Router } from 'express';
import { MaterialController } from '../../controllers/material.controller';

const router = Router();
const materialController = new MaterialController();

router.get('/catalog', (req, res) => materialController.getCatalog(req, res));
router.post('/catalog/add', (req, res) => materialController.addMaterial(req, res));
router.delete('/catalog/:id', (req, res) => materialController.deleteMaterial(req, res));

router.post('/stock-in', (req, res) => materialController.createStockIn(req, res));
router.put('/invoices/:id', (req, res) => materialController.updateStockIn(req, res));
router.delete('/invoices/:id', (req, res) => materialController.deleteStockIn(req, res));
router.get('/invoices', (req, res) => materialController.getInvoices(req, res));
router.get('/invoices/:id', (req, res) => materialController.getInvoiceDetails(req, res));

export default router;