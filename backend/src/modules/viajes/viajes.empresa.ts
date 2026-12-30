import { carrierTripView } from './viajes.fletero';
import { Request, Response } from 'express';
import { ViajeNacionalModel, ViajeInternacionalModel } from './viajes.model';
import { ProveedorModel } from '../proveedores/proveedores.model';
import { FleteroModel } from '../fleteros/fleteros.model';
import { ChoferModel } from '../choferes/choferes.model';
import { AppError } from '../../shared/errors/AppError';
import { CobranzaNacionalModel, CobranzaInternacionalModel, PagoNacionalModel, PagoInternacionalModel } from '../facturacion/facturacion.model';

export async function companyTrips(id: string, tipo: 'proveedor' | 'fletero', withBilling = false) {
    if (!/^[a-f\d]{24}$/i.test(id)) throw new AppError('Empresa inválida', 400);
    const entity = tipo === 'fletero' ? await FleteroModel.findById(id) : await ProveedorModel.findById(id);
    if (!entity) throw new AppError('Empresa no encontrada', 404);
    const criteria = tipo === 'fletero' ? { tipoAsignacion: 'fletero' as const, asignadoId: id } : { proveedorId: id };
    const fields = 'numeroOperativo codigoViaje origen destino detalle carga montoFleteroAr montoFleteroUsd tipo_comprobante_fletero numero_comprobante_fletero tarifaTotalAr tarifaTotalUsd fecha_salida fecha_llegada estado tipoAsignacion asignadoId tipo_comprobante numero_comprobante direccion_facturacion archivoPago.nombre archivoPago.tipo archivoPago.tamaño';
    // The tenant plugin also applies the current logistics operator's trip scope.
    const [national, international] = await Promise.all([
        ViajeNacionalModel.find(criteria).select(fields).sort({ fecha_salida: -1, createdAt: -1 }).lean(),
        ViajeInternacionalModel.find(criteria).select(fields).sort({ fecha_salida: -1, createdAt: -1 }).lean(),
    ]);
    const trips = [...national.map(trip => ({ ...trip, scope: 'nacionales' })), ...international.map(trip => ({ ...trip, scope: 'internacionales' }))];
    const ids = (type: string) => [...new Set(trips.filter(trip => trip.tipoAsignacion === type && /^[a-f\d]{24}$/i.test(trip.asignadoId || '')).map(trip => trip.asignadoId!))];
    const [drivers, carriers] = await Promise.all([
        ChoferModel.find({ _id: { $in: ids('chofer') } }).select('nombre').lean(),
        FleteroModel.find({ _id: { $in: ids('fletero') } }).select('nombre').lean(),
    ]);
    const cuit = String(entity.cuil_cuit || '').replace(/\D/g, '');
    const billing = withBilling && cuit ? await Promise.all(
        [CobranzaNacionalModel, CobranzaInternacionalModel, PagoNacionalModel, PagoInternacionalModel].map(model => model.find({
            cuit: new RegExp('^\\s*' + cuit.split('').join('[\\s.-]*') + '\\s*$'),
            tipo_comprobante: { $in: ['factura_a', 'factura_b', 'factura_c', 'factura_e'] },
        }).select('viajeId viajeIds tipo_comprobante numero_comprobante').lean()),
    ) : [[], [], [], []];
    return trips.map(original => {
        const trip = tipo === 'fletero' || original.direccion_facturacion === 'recibida' ? carrierTripView(original) : original;
        const catalog = trip.tipoAsignacion === 'chofer' ? drivers : trip.tipoAsignacion === 'fletero' ? carriers : [];
        const assigned = catalog.find(item => String(item._id) === trip.asignadoId);
        const scopeOffset = trip.scope === 'internacionales' ? 1 : 0;
        const directionOffset = tipo === 'fletero' || trip.direccion_facturacion === 'recibida' ? 2 : 0;
        const invoices = billing[scopeOffset + directionOffset];
        const facturado = !!(trip.tipo_comprobante && trip.numero_comprobante?.trim()) || invoices.some(invoice => (invoice.viajeId === String(trip._id) || invoice.viajeIds?.includes(String(trip._id))));
        return { ...trip, realizadoPor: assigned?.nombre || '', tipoRealizador: trip.tipoAsignacion || '', facturado };
    });
}

export const companyTripsHandler = (tipo: 'proveedor' | 'fletero') => async (req: Request, res: Response) => {
    const data = await companyTrips(req.params.id, tipo, req.query.facturacion === '1');
    res.json({ status: 'success', results: data.length, data });
};
