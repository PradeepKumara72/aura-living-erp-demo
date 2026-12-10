import { Router } from 'express';
import { IssueController } from '../../controllers/issue.controller';

const router = Router();
const issueController = new IssueController();

router.get('/lot-ref/:po_item_id', (req, res) => issueController.getLotRef(req, res));
router.post('/create', (req, res) => issueController.createIssue(req, res));
router.get('/history', (req, res) => issueController.getHistory(req, res));
router.get('/details/:id', (req, res) => issueController.getDetails(req, res));

export default router;