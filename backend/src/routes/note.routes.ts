import { Router } from 'express';
import { NoteController } from '../controllers/note.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router({ mergeParams: true });

router.post('/', authenticate, NoteController.create);
router.get('/', authenticate, NoteController.list);
router.put('/:id', authenticate, NoteController.update);
router.delete('/:id', authenticate, NoteController.delete);

export default router;
