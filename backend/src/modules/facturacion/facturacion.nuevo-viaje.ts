import mongoose from 'mongoose';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { NewTripFromInvoiceSchema } from './facturacion.dto';
import { IFacturacion, CobranzaNacionalModel, CobranzaInternacionalModel, PagoNacionalModel, PagoInternacionalModel } from './facturacion.model';
import { ViajeNacionalModel, ViajeInternacionalModel } from '../viajes/viajes.model';
import { ProveedorModel } from '../proveedores/proveedores.model';
import { FleteroModel } from '../fleteros/fleteros.model';
import { tenantContext } from '../../shared/tenant';
import { AppError } from '../../shared/errors/AppError';

export async function createInvoiceAndTrip(data: Partial<IFacturacion>, input: z.infer<typeof NewTripFromInvoiceSchema>, tipo: string) {
    const empresaId = tenantContext.getStore()?.empresaId;
    if (!empresaId) throw new AppError('Seleccioná una empresa operadora', 403);
    if (data.viajeId) throw new AppError('Elegí un viaje existente o creá uno nuevo', 400);
    if (!data.tipo_comprobante?.startsWith('factura_')) throw new AppError('Solo se puede crear un viaje a partir de una factura', 400);
    const entity = input.tipoEntidad === 'fletero' ? await FleteroModel.findById(input.entidadId) : await ProveedorModel.findById(input.entidadId);
    const cuit = String(data.cuit || '').replace(/\D/g, '');
    if (!entity || !cuit || String(entity.cuil_cuit || '').replace(/\D/g, '') !== cuit) throw new AppError('La empresa no corresponde a la factura', 400);
    if (input.tipoEntidad === 'fletero' && !tipo.startsWith('pagos')) throw new AppError('La factura del fletero debe ser recibida', 400);
    const models: Record<string, mongoose.Model<IFacturacion>> = { 'cobranzas-nacionales': CobranzaNacionalModel, 'cobranzas-internacionales': CobranzaInternacionalModel, 'pagos-nacionales': PagoNacionalModel, 'pagos-internacionales': PagoInternacionalModel };
    const invoices = models[tipo];
    const trips = tipo.includes('internacionales') ? ViajeInternacionalModel : ViajeNacionalModel;
    const key = JSON.stringify([empresaId, tipo, cuit, data.tipo_comprobante, data.numero_comprobante]);
    const invoiceId = new mongoose.Types.ObjectId(createHash('sha256').update('invoice:' + key).digest('hex').slice(0, 24));
    const tripId = new mongoose.Types.ObjectId(createHash('sha256').update('trip:' + key).digest('hex').slice(0, 24));
    const saveTransaction = () => mongoose.connection.transaction(async session => {
        const [trip] = await trips.create([{
            _id: tripId, origen: input.origen, destino: input.destino, detalle: data.detalle, fecha_salida: input.fecha_salida,
            estado: 'pendiente', direccion_facturacion: tipo.startsWith('pagos') ? 'recibida' : 'emitida',
            numero_comprobante: data.numero_comprobante, tipo_comprobante: data.tipo_comprobante, carga: data.detalle,
            ...(input.tipoEntidad === 'fletero' ? { tipoAsignacion: 'fletero', asignadoId: input.entidadId } : { proveedorId: input.entidadId, proveedor: entity.nombre }),
        }], { session });
        const [invoice] = await invoices.create([{ ...data, _id: invoiceId, viajeId: String(trip._id), estado: 'pendiente', monto_pagado: 0, monto_restante: data.monto, historial_pagos: [] }], { session });
        return invoice;
    });
    try { return await saveTransaction(); }
    catch (error) {
        const mongoError = error as { code?: number; message?: string };
        if (mongoError.code !== 20 || !/Transaction numbers are only allowed on a replica set member or mongos/i.test(mongoError.message || '')) throw error;
    }

    // Standalone MongoDB has no transactions. Stable IDs let retries resume
    // the same operation instead of allocating another trip or invoice.
    const invoiceData = { ...data, _id: invoiceId, viajeId: String(tripId), estado: 'pendiente' as const, monto_pagado: 0, monto_restante: data.monto, historial_pagos: [] };
    await new invoices(invoiceData).validate();
    const saved = await invoices.findById(invoiceId);
    if (saved) return saved;
    let trip = await trips.findById(tripId);
    if (!trip) {
        try {
            trip = await trips.create({
                _id: tripId, origen: input.origen, destino: input.destino, detalle: data.detalle, fecha_salida: input.fecha_salida,
                estado: 'pendiente', direccion_facturacion: tipo.startsWith('pagos') ? 'recibida' : 'emitida',
                ...(input.tipoEntidad === 'fletero' ? { tipoAsignacion: 'fletero', asignadoId: input.entidadId } : { proveedorId: input.entidadId, proveedor: entity.nombre }),
            });
        } catch (error) {
            if ((error as { code?: number }).code !== 11000) throw error;
            trip = await trips.findById(tripId);
            if (!trip) throw error;
        }
    }
    try { return await invoices.create(invoiceData); }
    catch (error) {
        const persisted = await invoices.findById(invoiceId);
        if (persisted) return persisted;
        // Keep the recoverable trip unbilled; never delete a trip another retry
        // may already have linked to its invoice.
        throw new AppError('El viaje se creó, pero no se pudo guardar la factura. Reintentá: se reutilizará el mismo viaje.', 503);
    }
}
