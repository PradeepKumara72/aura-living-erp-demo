import { Router } from 'express';
import { DeliveryController } from '../../controllers/delivery.controller';

const router = Router();
const deliveryController = new DeliveryController();

router.get('/ready-jobs', (req, res) => deliveryController.getReadyJobs(req, res));
router.post('/create', (req, res) => deliveryController.createDeliveryNote(req, res));
router.put('/update/:id', (req, res) => deliveryController.updateDeliveryNote(req, res));
router.delete('/delete/:id', (req, res) => deliveryController.deleteDeliveryNote(req, res));
router.get('/notes', (req, res) => deliveryController.getDeliveryNotes(req, res));
router.get('/notes/:id', (req, res) => deliveryController.getDeliveryNoteDetails(req, res));

export default router;