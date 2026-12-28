import { AuthRequest } from '../../shared/middleware/authMiddleware';

type User = AuthRequest['user'];
export const puedeGestionarPlanillas = (user: User) => Boolean(user?.role !== 'chofer' && user?.permisos?.some(permission => ['choferes', 'viajes', 'facturacion'].includes(permission)));
export const puedeEditarPlanilla = (user: User) => Boolean(user?.role !== 'chofer' && user?.permisos?.includes('choferes') && (user.role !== 'operador_administrativo' || user.permisos.includes('vincular-viajes')));
