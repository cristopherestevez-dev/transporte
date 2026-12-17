import { paginationMiddleware } from '../../shared/pagination';
import { Request, Response, Router } from 'express';
import {
    cobranzasNacionalesController,
    cobranzasInternacionalesController,
    pagosNacionalesController,
    pagosInternacionalesController
} from './facturacion.controller';
import { asyncHandler } from '../../shared/asyncHandler';

import { validateBody } from '../../shared/middleware/validationMiddleware';
import { CreateFacturacionSchema, GroupPaymentSchema, UpdateFacturacionSchema } from './facturacion.dto';
import { archivosRoutes } from './facturacion.archivos';
import { documentosViajeRoutes } from '../viajes/viajes.documentos';

import { pagosNacionalesService, pagosInternacionalesService } from './facturacion.service';

import { requirePermission } from '../../shared/middleware/authMiddleware';
import { InvoiceFromTripSchema, registerInvoiceFromTrip } from './facturacion.desde-viaje';

const router = Router();
router.use(archivosRoutes);
router.use(documentosViajeRoutes);

// Cobranzas Nacionales
router.get('/cobranzas/nacionales', paginationMiddleware, asyncHandler(cobranzasNacionalesController.getAll));
router.get('/cobranzas/nacionales/:id', asyncHandler(cobranzasNacionalesController.getOne));
router.post('/cobranzas/nacionales', validateBody(CreateFacturacionSchema), asyncHandler(cobranzasNacionalesController.create));
router.patch('/cobranzas/nacionales/:id', validateBody(UpdateFacturacionSchema), asyncHandler(cobranzasNacionalesController.update));
router.delete('/cobranzas/nacionales/:id', asyncHandler(cobranzasNacionalesController.delete));

// Cobranzas Internacionales
router.get('/cobranzas/internacionales', paginationMiddleware, asyncHandler(cobranzasInternacionalesController.getAll));
router.get('/cobranzas/internacionales/:id', asyncHandler(cobranzasInternacionalesController.getOne));
router.post('/cobranzas/internacionales', validateBody(CreateFacturacionSchema), asyncHandler(cobranzasInternacionalesController.create));
router.patch('/cobranzas/internacionales/:id', validateBody(UpdateFacturacionSchema), asyncHandler(cobranzasInternacionalesController.update));
router.delete('/cobranzas/internacionales/:id', asyncHandler(cobranzasInternacionalesController.delete));

for (const [scope, service] of [['nacionales', pagosNacionalesService], ['internacionales', pagosInternacionalesService]] as const) {
    router.post('/pagos/' + scope + '/recibo-viaje/:id', validateBody(InvoiceFromTripSchema.omit({ sinFactura: true })),
        asyncHandler(async (req: Request, res: Response) => {
            const data = await registerInvoiceFromTrip(scope, req.params.id, { ...req.body, sinFactura: true });
            res.status(data.created ? 201 : 200).json({ status: 'success', data });
        }));
    router.post('/pagos/' + scope + '/desde-viaje/:id', requirePermission('viajes'), validateBody(InvoiceFromTripSchema),
        asyncHandler(async (req: Request, res: Response) => {
            const data = await registerInvoiceFromTrip(scope, req.params.id, req.body);
            res.status(data.created ? 201 : 200).json({ status: 'success', data });
        }));
    router.post('/pagos/' + scope + '/orden-agrupada', validateBody(GroupPaymentSchema), asyncHandler(async (req: Request, res: Response) => {
        const data = await service.settleGroup(req.body);
        res.status(201).json({ status: 'success', data });
    }));
}

// Pagos Nacionales
router.get('/pagos/nacionales', paginationMiddleware, asyncHandler(pagosNacionalesController.getAll));
router.get('/pagos/nacionales/:id', asyncHandler(pagosNacionalesController.getOne));
router.post('/pagos/nacionales', validateBody(CreateFacturacionSchema), asyncHandler(pagosNacionalesController.create));
router.patch('/pagos/nacionales/:id', validateBody(UpdateFacturacionSchema), asyncHandler(pagosNacionalesController.update));
router.delete('/pagos/nacionales/:id', asyncHandler(pagosNacionalesController.delete));

// Pagos Internacionales
router.get('/pagos/internacionales', paginationMiddleware, asyncHandler(pagosInternacionalesController.getAll));
router.get('/pagos/internacionales/:id', asyncHandler(pagosInternacionalesController.getOne));
router.post('/pagos/internacionales', validateBody(CreateFacturacionSchema), asyncHandler(pagosInternacionalesController.create));
router.patch('/pagos/internacionales/:id', validateBody(UpdateFacturacionSchema), asyncHandler(pagosInternacionalesController.update));
router.delete('/pagos/internacionales/:id', asyncHandler(pagosInternacionalesController.delete));

export const facturacionRoutes = router;
