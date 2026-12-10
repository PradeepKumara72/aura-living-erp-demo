import { Router } from 'express';
import { OrderController } from '../../controllers/order.controller';

const router = Router();
const orderController = new OrderController();

router.get('/catalog', (req, res) => orderController.getCatalog(req, res));
router.post('/catalog/add', (req, res) => orderController.addSofaModel(req, res));
router.delete('/catalog/:id', (req, res) => orderController.deleteSofaModel(req, res));

router.post('/customers/add', (req, res) => orderController.addCustomer(req, res));

router.post('/create', (req, res) => orderController.createJob(req, res));
router.put('/update/:id', (req, res) => orderController.updateJob(req, res));
router.delete('/delete/:id', (req, res) => orderController.deleteJob(req, res));
router.post('/cancel/:id', (req, res) => orderController.cancelJob(req, res));
router.post('/reset-demo', (req, res) => orderController.resetDemoTransactions(req, res));
router.get('/jobs', (req, res) => orderController.getJobs(req, res));
router.get('/history', (req, res) => orderController.getOrdersHistory(req, res));
router.get('/details/:id', (req, res) => orderController.getOrderDetails(req, res));

export default router;