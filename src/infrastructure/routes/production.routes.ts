import { Router } from 'express';
import { ProductionController } from '../../controllers/production.controller';

const router = Router();
const prodController = new ProductionController();

router.get('/active-jobs', (req, res) => prodController.getActiveJobs(req, res));
router.post('/record', (req, res) => prodController.recordProduction(req, res));
router.get('/logs', (req, res) => prodController.getLogs(req, res));
router.get('/logs/:id', (req, res) => prodController.getLogById(req, res));
router.put('/logs/:id', (req, res) => prodController.updateLog(req, res));
router.delete('/logs/:id', (req, res) => prodController.deleteLog(req, res));

export default router;