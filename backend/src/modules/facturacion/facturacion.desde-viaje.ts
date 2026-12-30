import { carrierTripView } from '../viajes/viajes.fletero';
import { createHash } from 'node:crypto';
import { Types, ClientSession } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../shared/errors/AppError';
import { tenantContext } from '../../shared/tenant';
import { ViajeNacionalModel, ViajeInternacionalModel } from '../viajes/viajes.model';
import { ProveedorModel } from '../proveedores/proveedores.model';
import { FleteroModel } from '../fleteros/fleteros.model';
import { PagoNacionalModel, PagoInternacionalModel, CobranzaNacionalModel, CobranzaInternacionalModel } from './facturacion.model';
import { CreateFacturacionSchema } from './facturacion.dto';

export const InvoiceFromTripSchema = CreateFacturacionSchema.pick({
    fecha: true, moneda: true, monto: true, plazo: true,
}).extend({ sinFactura: z.boolean().optional() });

export async function registerInvoiceFromTrip(
    scope: 'nacionales' | 'internacionales', id: string, fields: z.infer<typeof InvoiceFromTripSchema>, session?: ClientSession, direction: 'pagos' | 'cobranzas' = 'pagos',
) {
    const empresaId = tenantContext.getStore()?.empresaId;
    if (!empresaId) throw new AppError('Seleccioná una empresa operadora', 403);
    if (!/^[a-f0-9]{24}$/i.test(id)) throw new AppError('Viaje inválido', 400);

    const trips = scope === 'nacionales' ? ViajeNacionalModel : ViajeInternacionalModel;
    const isCollection = direction === 'cobranzas';
    const payments = isCollection ? (scope === 'nacionales' ? CobranzaNacionalModel : CobranzaInternacionalModel) : (scope === 'nacionales' ? PagoNacionalModel : PagoInternacionalModel);
    const criteria = isCollection ? { _id: id, direccion_facturacion: { $ne: 'recibida' as const } } : fields.sinFactura ? { _id: id, tipoAsignacion: 'fletero' as const } : { _id: id, $or: [{ direccion_facturacion: 'recibida' as const }, { tipoAsignacion: 'fletero' as const }] };
    const trip = await trips.findOne(criteria).session(session || null);
    if (!trip) throw new AppError(isCollection ? 'No se encontró el viaje para registrar el cobro' : 'No se encontró el viaje que nos facturan', 404);
    const invoiceTrip = !isCollection ? carrierTripView(typeof trip.toObject === 'function' ? trip.toObject() : trip) : trip;
    if (!fields.sinFactura && (!invoiceTrip.tipo_comprobante || !invoiceTrip.numero_comprobante?.trim())) {
        throw new AppError('Completá el tipo y número de factura en el viaje', 400);
    }

    const carrierIssuer = !isCollection && trip.tipoAsignacion === 'fletero';
    const issuerId = carrierIssuer ? trip.asignadoId : trip.proveedorId;
    if (!issuerId || !/^[a-f0-9]{24}$/i.test(issuerId)) {
        throw new AppError('Seleccioná la empresa o el fletero que emitió la factura', 400);
    }
    const issuer = carrierIssuer ? await FleteroModel.findById(issuerId).session(session || null) : await ProveedorModel.findById(issuerId).session(session || null);
    const cuit = issuer?.cuil_cuit?.replace(/\D/g, '');
    if (!issuer || !cuit) throw new AppError('Completá el CUIT/CUIL del emisor', 400);

    const number = fields.sinFactura ? `VIAJE-${trip.codigoViaje || id}` : invoiceTrip.numero_comprobante!.trim();
    const identity = { tipo_comprobante: fields.sinFactura ? 'recibo' : invoiceTrip.tipo_comprobante, numero_comprobante: number };
    const cuitPattern = new RegExp('^\\s*' + cuit.split('').join('[\\s-]*') + '\\s*$');
    const existing = await payments.findOne(fields.sinFactura ? { $or: [{ viajeId: id }, { viajeIds: id }], cuit: cuitPattern, tipo_comprobante: { $ne: 'nota_credito' } } : { ...identity, cuit: cuitPattern }).session(session || null);
    if (existing) return { payment: existing, created: false };

    const key = JSON.stringify([empresaId, scope, cuit, identity.tipo_comprobante, number]);
    const paymentId = new Types.ObjectId(createHash('sha256').update(key).digest('hex').slice(0, 24));
    try {
        const { sinFactura, ...values } = fields;
        const [payment] = await payments.create([{
            _id: paymentId, ...values, ...identity, viajeId: id, razon_social: issuer.nombre, cuit,
            sinFactura: !!fields.sinFactura,
            detalle: trip.detalle || [trip.origen, trip.destino].filter(Boolean).join(' → '),
            estado: 'pendiente', monto_pagado: 0, monto_restante: fields.monto, historial_pagos: [],
        }], { session });
        return { payment, created: true };
    } catch (error) {
        if (session) throw error;
        if ((error as { code?: number }).code !== 11000) throw error;
        const payment = await payments.findById(paymentId);
        if (!payment) throw error;
        return { payment, created: false };
    }
}
