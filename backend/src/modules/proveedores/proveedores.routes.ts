import { paginationMiddleware } from '../../shared/pagination';
import { Router } from 'express';
import { ProveedoresController } from './proveedores.controller';
import { asyncHandler } from '../../shared/asyncHandler';
import { companyTripsHandler } from '../viajes/viajes.empresa';

const router = Router();
const proveedoresController = new ProveedoresController();

router.get('/', paginationMiddleware, asyncHandler(proveedoresController.getAll));
router.get('/:id', asyncHandler(proveedoresController.getOne));
router.get('/:id/viajes', asyncHandler(companyTripsHandler('proveedor')));
router.post('/', asyncHandler(proveedoresController.create));
router.patch('/:id', asyncHandler(proveedoresController.update));
router.delete('/:id', asyncHandler(proveedoresController.delete));

export const proveedoresRoutes = router;
