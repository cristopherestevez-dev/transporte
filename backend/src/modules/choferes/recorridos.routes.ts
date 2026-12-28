import { puedeEditarPlanilla } from './planillas.permisos';
import { Router, Response } from 'express';
import mongoose, { ClientSession, Model } from 'mongoose';
import { z } from 'zod';
import { AuthRequest, requirePermission } from '../../shared/middleware/authMiddleware';
import { validateBody } from '../../shared/middleware/validationMiddleware';
import { asyncHandler } from '../../shared/asyncHandler';
import { AppError } from '../../shared/errors/AppError';
import { isStandaloneTransactionError } from '../../shared/mongoTransactions';
import { IViaje, ViajeNacionalModel, ViajeInternacionalModel } from '../viajes/viajes.model';
import { UpdateViajeSchema } from '../viajes/viajes.dto';

const id = z.string().regex(/^[a-f\d]{24}$/i);
const reference = z.object({ tipo: z.enum(['nacional', 'internacional']), id, version: z.string().datetime().optional() }).strict();
export const CrearRecorridoSchema = z.object({ ida: reference, vuelta: reference }).strict()
    .refine(value => value.ida.tipo !== value.vuelta.tipo || value.ida.id !== value.vuelta.id, 'Elegí dos viajes distintos');
const financialChanges = UpdateViajeSchema.pick({
    montoViajeChoferAr: true, montoViajeChoferUsd: true, tarifaChoferPorcentaje: true,
    tarifaChoferAr: true, tarifaChoferUsd: true, tarifaChoferUsdAr: true, estadiaCh: true,
    estadiaAr: true, totalChofer: true, viaticoChileno: true, peajeCh: true, devolCh: true,
    restoCh: true, restoChAr: true, viaticoArgentino: true, peajeAr: true, devolAr: true,
    restoAr: true, adelantoEliminado: true, adelantosAdicionales: true, adelantoMonto: true, adelantoMoneda: true, adelantoDetalle: true, adelantoFecha: true, adelantoMedioPago: true,
    adelantoAr: true, pago: true, subtotal: true,
}).strict();
export const EditarRecorridoSchema = z.object({ viajes: z.array(reference.extend({ cambios: financialChanges })).length(2) }).strict()
    .refine(value => value.viajes[0].tipo !== value.viajes[1].tipo || value.viajes[0].id !== value.viajes[1].id, 'Elegí dos viajes distintos');
type Reference = z.infer<typeof reference>;
const modelFor = (tipo: Reference['tipo']) => tipo === 'nacional' ? ViajeNacionalModel : ViajeInternacionalModel;

export function recorridosRoutes(planillas: Model<any>) {
    const router = Router();
    router.use('/chofer/:choferId/recorridos', requirePermission('choferes'));

    function editor(req: AuthRequest) {
        if (!puedeEditarPlanilla(req.user) || !req.user?.empresaId || !req.user?.userId) throw new AppError('Tu perfil no puede editar esta planilla', 403);
        if (!id.safeParse(req.params.choferId).success) throw new AppError('Chofer inválido', 400);
        return req.user;
    }
    function checkTrip(req: AuthRequest, trip: IViaje) {
        if (trip.tipoAsignacion !== 'chofer' || trip.asignadoId !== req.params.choferId) throw new AppError('Los viajes deben pertenecer al mismo chofer', 400);
        if (trip.operadorLogisticoId && trip.operadorLogisticoId !== req.user?.userId) throw new AppError('No podés editar viajes asignados a otro operador', 403);
    }
    async function checkMonth(req: AuthRequest, trips: IViaje[], session: ClientSession) {
        const months = trips.map(trip => trip.mesPlanilla || trip.fecha_salida?.slice(0, 7));
        if (!months[0] || months.some(month => month !== months[0])) throw new AppError('La ida y la vuelta deben estar en el mismo mes de planilla', 400);
        if (await planillas.exists({ empresaId: req.user!.empresaId, choferId: req.params.choferId, mes: months[0], reabierta: { $ne: true } }).session(session)) throw new AppError('La planilla está cerrada', 409);
    }
    async function readTrip(req: AuthRequest, ref: Reference, session: ClientSession) {
        const trip = await modelFor(ref.tipo).findById(ref.id).session(session);
        if (!trip) throw new AppError('Viaje no encontrado', 404);
        checkTrip(req, trip);
        if (ref.version && new Date(ref.version).getTime() !== new Date(trip.updatedAt).getTime()) throw new AppError('El viaje cambió. Actualizá la planilla', 409);
        return trip;
    }
    const dto = (trip: IViaje, tipo: Reference['tipo']) => ({ ...trip.toObject(), tipoViaje: tipo, recorridoChoferId: trip.recorridoChoferId || null, recorridoChoferOrden: trip.recorridoChoferOrden || null, soloLectura: false });
    async function transaction(work: (session: ClientSession) => Promise<unknown>) {
        const session = await mongoose.startSession();
        try { return await session.withTransaction(() => work(session)); }
        catch (error) {
            if (isStandaloneTransactionError(error)) throw new AppError('Para vincular y editar ida y vuelta, MongoDB debe tener transacciones habilitadas', 503);
            throw error;
        } finally { await session.endSession(); }
    }

    router.post('/chofer/:choferId/recorridos', requirePermission('vincular-viajes'), validateBody(CrearRecorridoSchema), asyncHandler(async (req: AuthRequest, res: Response) => {
        editor(req);
        const refs: Reference[] = [req.body.ida, req.body.vuelta];
        const data = await transaction(async session => {
            const trips = [];
            for (const ref of refs) trips.push(await readTrip(req, ref, session));
            await checkMonth(req, trips, session);
            if (trips.some(trip => trip.recorridoChoferId)) throw new AppError('Uno de los viajes ya está vinculado a otro recorrido', 409);
            const recorridoChoferId = new mongoose.Types.ObjectId().toString();
            const saved = [];
            for (let index = 0; index < refs.length; index++) {
                const trip = await modelFor(refs[index].tipo).findOneAndUpdate({ _id: refs[index].id, updatedAt: trips[index].updatedAt }, { $set: { recorridoChoferId, recorridoChoferOrden: index === 0 ? 'ida' : 'vuelta' } }, { new: true, runValidators: true, session });
                if (!trip) throw new AppError('El viaje cambió. Actualizá la planilla', 409);
                saved.push(dto(trip, refs[index].tipo));
            }
            return saved;
        });
        res.status(201).json({ data });
    }));

    router.patch('/chofer/:choferId/recorridos/:recorridoId', validateBody(EditarRecorridoSchema), asyncHandler(async (req: AuthRequest, res: Response) => {
        editor(req);
        if (!id.safeParse(req.params.recorridoId).success) throw new AppError('Recorrido inválido', 400);
        const refs: z.infer<typeof EditarRecorridoSchema>['viajes'] = req.body.viajes;
        const data = await transaction(async session => {
            const trips = [];
            for (const ref of refs) {
                const trip = await readTrip(req, ref, session);
                if (trip.recorridoChoferId !== req.params.recorridoId) throw new AppError('El viaje no pertenece a este recorrido', 409);
                trips.push(trip);
            }
            await checkMonth(req, trips, session);
            const saved = [];
            for (let index = 0; index < refs.length; index++) {
                const ref = refs[index];
                const trip = await modelFor(ref.tipo).findOneAndUpdate({ _id: ref.id, recorridoChoferId: req.params.recorridoId, updatedAt: trips[index].updatedAt }, { $set: ref.cambios }, { new: true, runValidators: true, session });
                if (!trip) throw new AppError('El viaje cambió. Actualizá la planilla', 409);
                saved.push(dto(trip, ref.tipo));
            }
            return saved;
        });
        res.json({ data });
    }));

    router.post('/chofer/:choferId/recorridos/:recorridoId/separar', requirePermission('vincular-viajes'), asyncHandler(async (req: AuthRequest, res: Response) => {
        editor(req);
        if (!id.safeParse(req.params.recorridoId).success) throw new AppError('Recorrido inválido', 400);
        const data = await transaction(async session => {
            const trips: { trip: IViaje; tipo: Reference['tipo'] }[] = [];
            for (const tipo of ['nacional', 'internacional'] as const) {
                const found = await modelFor(tipo).find({ recorridoChoferId: req.params.recorridoId, asignadoId: req.params.choferId }).session(session);
                for (const trip of found) { checkTrip(req, trip); trips.push({ trip, tipo }); }
            }
            if (trips.length !== 2) throw new AppError('No se encontró el recorrido completo', 404);
            await checkMonth(req, trips.map(row => row.trip), session);
            const saved = [];
            for (const { trip, tipo } of trips) {
                const updated = await modelFor(tipo).findOneAndUpdate({ _id: trip._id, updatedAt: trip.updatedAt }, { $unset: { recorridoChoferId: 1, recorridoChoferOrden: 1 } }, { new: true, runValidators: true, session });
                if (!updated) throw new AppError('El viaje cambió. Actualizá la planilla', 409);
                saved.push(dto(updated, tipo));
            }
            return saved;
        });
        res.json({ data });
    }));
    return router;
}
