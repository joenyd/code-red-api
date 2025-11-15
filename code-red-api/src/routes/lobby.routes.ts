import { Router } from 'express';
import { getLobbies, getLobbyByCode } from '../controllers/lobby.controller';

const router = Router();

router.get('/', getLobbies);
router.get('/:code', getLobbyByCode);

export default router;