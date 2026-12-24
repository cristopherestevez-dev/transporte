import mongoose, { ClientSession } from 'mongoose';
import { IFacturacion, PagoNacionalModel, PagoInternacionalModel } from './facturacion.model';
import { ViajeNacionalModel, ViajeInternacionalModel } from '../viajes/viajes.model';

// Keep the persisted operational state consistent with a fully settled payment.
// Grouped payments pass their transaction through, including the status event.
export async function finalizePaidTrip(payment: IFacturacion, tipo: string, session?: ClientSession) {
    const ids = [...new Set([...(payment.viajeIds || []), ...(payment.viajeId ? [payment.viajeId] : [])])];
    for (const viajeId of ids) await finalizeOneTrip({ estado: payment.estado, tipo_comprobante: payment.tipo_comprobante, viajeId }, tipo, session);
}

async function finalizeOneTrip(payment: Pick<IFacturacion, 'estado' | 'tipo_comprobante' | 'viajeId'>, tipo: string, session?: ClientSession) {
    if (!tipo.startsWith('pagos-') || payment.estado !== 'pagado' || payment.tipo_comprobante === 'nota_credito' || !payment.viajeId || !/^[a-f\d]{24}$/i.test(payment.viajeId)) return;
    const international = tipo === 'pagos-internacionales';
    const payments = international ? PagoInternacionalModel : PagoNacionalModel;
    const trips = international ? ViajeInternacionalModel : ViajeNacionalModel;
    const pending = await payments.exists({ $or: [{ viajeId: payment.viajeId }, { viajeIds: payment.viajeId }], estado: { $ne: 'pagado' }, tipo_comprobante: { $ne: 'nota_credito' } }).session(session || null);
    if (pending) return;
    for (let attempt = 0; attempt < 2; attempt++) {
        const trip = await trips.findById(payment.viajeId).select('estado').session(session || null);
        if (!trip || !['pendiente', 'en_transito'].includes(trip.estado)) return;
        const updated = await trips.findOneAndUpdate({ _id: trip._id, estado: trip.estado }, {
            $set: { estado: 'finalizado' },
            $push: { notificationEvents: { eventId: new mongoose.Types.ObjectId().toString(), previous: trip.estado, current: 'finalizado', createdAt: new Date() } },
        }, { new: true, runValidators: true, session });
        if (updated) return;
    }
}
