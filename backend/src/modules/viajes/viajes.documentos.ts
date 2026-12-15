import mongoose, { Schema } from 'mongoose';
import { Request, Response, Router } from 'express';
import { ViajeNacionalModel, ViajeInternacionalModel } from './viajes.model';
import { tenantContext } from '../../shared/tenant';
import { AppError } from '../../shared/errors/AppError';
import { asyncHandler } from '../../shared/asyncHandler';
import { validarArchivo } from '../facturacion/facturacion.archivos';

const schema = new Schema({
    empresaId: { type: String, required: true }, viajeId: { type: String, required: true },
    scope: { type: String, required: true }, nombre: { type: String, required: true },
    tipo: { type: String, required: true }, tamaño: { type: Number, required: true },
    data: { type: Buffer, required: true, select: false },
}, { collection: 'documentosViaje', timestamps: true });
schema.index({ empresaId: 1, viajeId: 1, scope: 1 });
export const DocumentoViaje = mongoose.model('DocumentoViaje', schema);
export const documentosViajeRoutes = Router();

for (const [scope, trips] of [['nacionales', ViajeNacionalModel], ['internacionales', ViajeInternacionalModel]] as const) {
    const path = `/viajes/${scope}/:id/documentos`;
    async function owned(req: Request) {
        const empresaId = tenantContext.getStore()?.empresaId;
        if (!empresaId) throw new AppError('Empresa operadora requerida', 403);
        if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Viaje inválido', 400);
        if (!await trips.findById(req.params.id).select('_id')) throw new AppError('Viaje no encontrado', 404);
        return { empresaId, viajeId: req.params.id, scope };
    }
    documentosViajeRoutes.get(path, asyncHandler(async (req: Request, res: Response) => {
        const filter = await owned(req);
        const data = await DocumentoViaje.find(filter).select('_id nombre tipo tamaño createdAt').sort({ createdAt: -1, _id: -1 }).lean();
        res.json({ status: 'success', data });
    }));
    documentosViajeRoutes.post(path, asyncHandler(async (req: Request, res: Response) => {
        const filter = await owned(req);
        const archivo = validarArchivo(req.body);
        const doc = await DocumentoViaje.create({ ...filter, ...archivo });
        res.status(201).json({ status: 'success', data: { _id: doc._id, nombre: doc.nombre, tipo: doc.tipo, tamaño: doc.tamaño, createdAt: doc.createdAt } });
    }));
    documentosViajeRoutes.get(path + '/:documentId', asyncHandler(async (req: Request, res: Response) => {
        const filter = await owned(req);
        if (!/^[a-f\d]{24}$/i.test(req.params.documentId)) throw new AppError('Documento inválido', 400);
        const doc = await DocumentoViaje.findOne({ ...filter, _id: req.params.documentId }).select('+data');
        if (!doc) throw new AppError('Documento no encontrado', 404);
        res.set({ 'Content-Type': doc.tipo, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
        res.send(doc.data);
    }));
}
