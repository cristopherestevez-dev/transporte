import { Router, Response } from 'express';
import { authMiddleware, AuthRequest, requirePermission, requireSecurityProfile } from '../../shared/middleware/authMiddleware';
import { asyncHandler } from '../../shared/asyncHandler';
import { AppError } from '../../shared/errors/AppError';
import { EmpresaOperadora } from './empresas.model';
import { z } from 'zod';
import { validateBody } from '../../shared/middleware/validationMiddleware';

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
    const parsed = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Ingresá una fecha válida');
export const EmpresaPerfilSchema = z.object({
    nombre: z.string().trim().min(1).max(200),
    cuit: z.string().trim().max(30),
    domicilio: z.string().trim().max(500),
    numero_paut: z.string().trim().max(100),
    permiso_internacional: z.string().trim().max(100),
    vencimiento_permiso: z.union([fecha, z.literal('')]),
    logo: z.string(),
}).partial().strict().refine(value => Object.keys(value).length > 0, 'Ingresá los datos a actualizar');
const profileFields = 'nombre codigo cuit domicilio numero_paut permiso_internacional vencimiento_permiso +logo';

export function validarLogo(logo: unknown) {
    if (typeof logo !== 'string') throw new AppError('Elegí un logo PNG o JPG', 400);
    const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(logo);
    if (!match) throw new AppError('Elegí un logo PNG o JPG', 400);
    const bytes = Buffer.from(match[2], 'base64');
    if (!bytes.length || bytes.length > 1024 * 1024) throw new AppError('El logo debe tener como máximo 1 MB', 400);
    const valid = match[1] === 'png' ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    if (!valid) throw new AppError('El contenido del logo no corresponde a una imagen PNG o JPG', 400);
    return logo;
}
export const empresaPerfilRoutes = Router();
empresaPerfilRoutes.get('/empresa/perfil', authMiddleware, asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.user?.empresaId) throw new AppError('Tu cuenta no tiene una empresa vinculada', 403);
    const company = await EmpresaOperadora.findById(req.user.empresaId).select(profileFields);
    if (!company) throw new AppError('Empresa no encontrada', 404);
    res.json({ status: 'success', data: company });
}));
empresaPerfilRoutes.patch('/empresa/perfil', authMiddleware, requirePermission('configuracion'), requireSecurityProfile, validateBody(EmpresaPerfilSchema), asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.user?.empresaId) throw new AppError('Tu cuenta no tiene una empresa vinculada', 403);
    const update = { ...req.body };
    if (update.logo !== undefined) update.logo = validarLogo(update.logo);
    const company = await EmpresaOperadora.findByIdAndUpdate(req.user.empresaId, { $set: update }, { new: true, runValidators: true }).select(profileFields);
    if (!company) throw new AppError('Empresa no encontrada', 404);
    res.json({ status: 'success', data: company });
}));


export const CotizacionesSchema = z.object({
    USD: z.number().finite().positive().max(1_000_000_000),
    CLP: z.number().finite().positive().max(1_000_000_000),
}).strict();

empresaPerfilRoutes.get('/empresa/cotizaciones', authMiddleware, asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.user?.empresaId) throw new AppError('Empresa operadora requerida', 403);
    const company = await EmpresaOperadora.findById(req.user.empresaId).select('cotizaciones');
    if (!company) throw new AppError('Empresa no encontrada', 404);
    res.json({ data: { USD: company.cotizaciones?.USD ?? null, CLP: company.cotizaciones?.CLP ?? null } });
}));
empresaPerfilRoutes.patch('/empresa/cotizaciones', authMiddleware, requirePermission('choferes', 'facturacion'), validateBody(CotizacionesSchema), asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!req.user?.empresaId) throw new AppError('Empresa operadora requerida', 403);
    const company = await EmpresaOperadora.findByIdAndUpdate(req.user.empresaId, { $set: { cotizaciones: req.body } }, { new: true, runValidators: true }).select('cotizaciones');
    if (!company) throw new AppError('Empresa no encontrada', 404);
    res.json({ data: company.cotizaciones });
}));
