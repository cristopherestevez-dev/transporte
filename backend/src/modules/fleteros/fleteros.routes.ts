import { paginationMiddleware } from '../../shared/pagination';
import { Router } from 'express';
import { FleterosController } from './fleteros.controller';
import { asyncHandler } from '../../shared/asyncHandler';
import { companyTripsHandler } from '../viajes/viajes.empresa';

const router = Router();
const fleterosController = new FleterosController();

router.get('/', paginationMiddleware, asyncHandler(fleterosController.getAll));
router.get('/:id', asyncHandler(fleterosController.getOne));
router.get('/:id/viajes', asyncHandler(companyTripsHandler('fletero')));
router.post('/', asyncHandler(fleterosController.create));
router.patch('/:id', asyncHandler(fleterosController.update));
router.delete('/:id', asyncHandler(fleterosController.delete));

export const fleterosRoutes = router;
