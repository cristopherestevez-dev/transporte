import { inlineFileDisposition } from '../../shared/fileDisposition';
import mongoose, { Schema } from 'mongoose';
import { Request, Response, Router } from 'express';
import { ViajeNacionalModel, ViajeInternacionalModel } from './viajes.model';
import { tenantContext } from '../../shared/tenant';
import { AppError } from '../../shared/errors/AppError';
import { asyncHandler } from '../../shared/asyncHandler';
import { validarArchivo } from '../facturacion/facturacion.archivos';
import { CobranzaNacionalModel, CobranzaInternacionalModel, PagoNacionalModel, PagoInternacionalModel } from '../facturacion/facturacion.model';

const schema = new Schema({
    empresaId: { type: String, required: true }, viajeId: { type: String, required: function () { return !this.facturaId; } },
    facturaId: { type: String }, billingKind: { type: String },
    scope: { type: String, required: true }, nombre: { type: String, required: true },
    tipo: { type: String, required: true }, tamaño: { type: Number, required: true },
    data: { type: Buffer, required: true, select: false },
}, { collection: 'documentosViaje', timestamps: true });
schema.index({ empresaId: 1, viajeId: 1, scope: 1 });
schema.index({ empresaId: 1, facturaId: 1, billingKind: 1, scope: 1 });
export const DocumentoViaje = mongoose.model('DocumentoViaje', schema);
export const documentosViajeRoutes = Router();

const parents = [
    ['nacionales', ViajeNacionalModel, 'viajes'], ['internacionales', ViajeInternacionalModel, 'viajes'],
    ['nacionales', CobranzaNacionalModel, 'cobranzas'], ['internacionales', CobranzaInternacionalModel, 'cobranzas'],
    ['nacionales', PagoNacionalModel, 'pagos'], ['internacionales', PagoInternacionalModel, 'pagos'],
] as const;
for (const [scope, parent, kind] of parents) {
    const path = `/${kind}/${scope}/:id/documentos`;
    async function owned(req: Request) {
        const empresaId = tenantContext.getStore()?.empresaId;
        if (!empresaId) throw new AppError('Empresa operadora requerida', 403);
        if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Viaje inválido', 400);
        if (!await (parent as mongoose.Model<any>).findById(req.params.id).select('_id')) throw new AppError('Registro no encontrado', 404);
        return kind === 'viajes' ? { empresaId, viajeId: req.params.id, scope }
            : { empresaId, facturaId: req.params.id, billingKind: kind, scope };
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
        res.set({ 'Content-Disposition': inlineFileDisposition(doc.nombre), 'Content-Type': doc.tipo, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
        res.send(doc.data);
    }));
}
