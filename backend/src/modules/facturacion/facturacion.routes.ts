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
import { CreateFacturacionSchema, GroupPaymentSchema, GroupTripPaymentSchema, UpdateFacturacionSchema } from './facturacion.dto';
import mongoose from 'mongoose';
import { AppError } from '../../shared/errors/AppError';
import { isStandaloneTransactionError } from '../../shared/mongoTransactions';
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
    router.post('/pagos/' + scope + '/orden-viajes', validateBody(GroupTripPaymentSchema), asyncHandler(async (req: Request, res: Response) => {
        const session = await mongoose.startSession();
        try {
            const data = await session.withTransaction(async () => {
                const invoices = [...req.body.facturas];
                for (const row of invoices) {
                    const existing = await service.getById(row.id, session);
                    if (existing.moneda !== req.body.moneda) throw new AppError('Los pagos deben tener la misma moneda', 400);
                }
                for (const trip of req.body.viajes) {
                    const result = await registerInvoiceFromTrip(scope, trip.id, { monto: trip.monto, moneda: req.body.moneda, fecha: req.body.pago.fecha, plazo: 0, sinFactura: true }, session);
                    if (!result.created) throw new AppError('Un viaje ya tiene un pago registrado. Actualizá la lista y seleccioná su comprobante', 409);
                    invoices.push({ id: String(result.payment._id), version: result.payment.updatedAt.toISOString() });
                }
                return service.settleGroup({ cancelar_saldo: req.body.cancelar_saldo, confirmar_diferencia: req.body.confirmar_diferencia, facturas: invoices, pago: req.body.pago, orden_pago_pdf: req.body.orden_pago_pdf, orden_pago_url: req.body.orden_pago_url }, session);
            });
            res.status(201).json({ status: 'success', data });
        } catch (error) {
            if (isStandaloneTransactionError(error)) throw new AppError('Para pagar varios viajes juntos, MongoDB debe tener transacciones habilitadas', 503);
            throw error;
        } finally { await session.endSession(); }
    }));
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

for (const scope of ['nacionales', 'internacionales'] as const) {
    router.post('/cobranzas/' + scope + '/desde-viaje/:id', validateBody(InvoiceFromTripSchema.omit({ sinFactura: true })),
        asyncHandler(async (req: Request, res: Response) => {
            const data = await registerInvoiceFromTrip(scope, req.params.id, req.body, undefined, 'cobranzas');
            res.status(data.created ? 201 : 200).json({ status: 'success', data });
        }));
    router.post('/cobranzas/' + scope + '/recibo-viaje/:id', validateBody(InvoiceFromTripSchema.omit({ sinFactura: true })),
        asyncHandler(async (req: Request, res: Response) => {
            const data = await registerInvoiceFromTrip(scope, req.params.id, { ...req.body, sinFactura: true }, undefined, 'cobranzas');
            res.status(data.created ? 201 : 200).json({ status: 'success', data });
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
