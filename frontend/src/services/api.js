const API_URL = "/api/backend";
function notifyFinancialChange(endpoint) {
  if (endpoint.startsWith('/facturacion/') && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('financial-data-changed'));
    try { window.localStorage.setItem('atlasops:financial-change', Date.now() + ':' + Math.random()); } catch {}
  }
}

async function checkResponse(res) {
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    if (error.code === 'SERVICE_SUSPENDED' && typeof window !== 'undefined') window.dispatchEvent(new Event('service-suspended'));
    const details = Array.isArray(error.errors) ? error.errors.filter(issue => typeof issue.message === 'string').map(issue => `${issue.field ? issue.field + ': ' : ''}${issue.message}`).join('; ') : '';
    throw new Error([error.message || `Error HTTP: ${res.status}`, details].filter(Boolean).join(': '));
  }
}

class ApiService {
  async getPage(endpoint, { page = 1, pageSize = 5, search = '', ...filters } = {}) {
    const url = new URL(`${API_URL}${endpoint}`, window.location.origin);
    Object.entries({ page, pageSize, search, ...filters }).forEach(([key, value]) => { if (value !== undefined && value !== '') url.searchParams.set(key, String(value)); });
    const res = await fetch(url.pathname + url.search);
    await checkResponse(res);
    return res.json();
  }
  async get(endpoint) {
    const res = await fetch(`${API_URL}${endpoint}`);
    await checkResponse(res);
    const json = await res.json();
    // Full datasets are needed by lookups and financial summaries. Each request
    // still follows the server pagination contract; tables use getPage directly.
    if (Array.isArray(json.data) && json.pagination) {
      const items = [...json.data];
      const url = new URL(`${API_URL}${endpoint}`, window.location.origin);
      for (let page = 2; page <= json.pagination.totalPages; page++) {
        url.searchParams.set('page', String(page)); url.searchParams.set('pageSize', String(json.pagination.pageSize));
        const result = await fetch(url.pathname + url.search); await checkResponse(result);
        items.push(...(await result.json()).data);
      }
      return items;
    }
    return json.data;
  }

  async post(endpoint, data) {
    const res = await fetch(`${API_URL}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    await checkResponse(res);
    const json = await res.json();
    notifyFinancialChange(endpoint);
    return json.data;
  }

  async patch(endpoint, data) {
    const res = await fetch(`${API_URL}${endpoint}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    await checkResponse(res);
    const json = await res.json();
    notifyFinancialChange(endpoint);
    return json.data;
  }

  async put(endpoint, data) {
    const res = await fetch(`${API_URL}${endpoint}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    await checkResponse(res);
    const json = await res.json();
    notifyFinancialChange(endpoint);
    return json.data;
  }


  async delete(endpoint) {
    const res = await fetch(`${API_URL}${endpoint}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
    });
    await checkResponse(res);
    notifyFinancialChange(endpoint);
    return true;
  }

  // Dashboard
  async getStats() {
    return this.get("/dashboard/stats");
  }

  async getRecentTrips(options = {}) {
    return this.getPage("/dashboard/recent-trips", options);
  }

  // Notifications
  async getNotifications() {
    return this.get("/notifications");
  }

  async markNotificationAsRead(id) {
    // Assuming marking as read might not return data, or returns a simple status
    // If the backend returns data, adjust this to return json.data
    return this.put(`/notifications/${id}/read`, {});
  }

  async clearNotifications() {
    return this.delete("/notifications");
  }

  // Proveedores
  async getProveedores() {
    return this.get("/proveedores");
  }

  async createProveedor(data) {
    return this.post("/proveedores", data);
  }

  async updateProveedor(id, data) {
    return this.patch(`/proveedores/${id}`, data);
  }

  async deleteProveedor(id) {
    return this.delete(`/proveedores/${id}`);
  }

  // Fleteros
  async getFleteros() {
    return this.get("/fleteros");
  }

  async createFletero(data) {
    return this.post("/fleteros", data);
  }

  async updateFletero(id, data) {
    return this.patch(`/fleteros/${id}`, data);
  }

  async deleteFletero(id) {
    return this.delete(`/fleteros/${id}`);
  }

  // Camiones
  async getCamiones() {
    return this.get("/camiones");
  }

  async createCamion(data) {
    return this.post("/camiones", data);
  }

  async updateCamion(id, data) {
    return this.patch(`/camiones/${id}`, data);
  }

  async deleteCamion(id) {
    return this.delete(`/camiones/${id}`);
  }

  // Semirremolques
  async getSemirremolques() {
    return this.get("/semirremolques");
  }

  async createSemirremolque(data) {
    return this.post("/semirremolques", data);
  }

  async updateSemirremolque(id, data) {
    return this.patch(`/semirremolques/${id}`, data);
  }

  async deleteSemirremolque(id) {
    return this.delete(`/semirremolques/${id}`);
  }

  // Choferes
  async getChoferes() {
    return this.get("/choferes");
  }

  async createChofer(data) {
    return this.post("/choferes", data);
  }

  async updateChofer(id, data) {
    return this.patch(`/choferes/${id}`, data);
  }

  async deleteChofer(id) {
    return this.delete(`/choferes/${id}`);
  }

  // Viajes Nacionales
  async getViajesNacionales() {
    return this.get("/viajes/nacionales");
  }

  async createViajeNacional(data) {
    return this.post("/viajes/nacionales", data);
  }

  async updateViajeNacional(id, data) {
    return this.patch(`/viajes/nacionales/${id}`, data);
  }

  async deleteViajeNacional(id) {
    return this.delete(`/viajes/nacionales/${id}`);
  }

  // Viajes Internacionales
  async getViajesInternacionales() {
    return this.get("/viajes/internacionales");
  }

  async createViajeInternacional(data) {
    return this.post("/viajes/internacionales", data);
  }

  async updateViajeInternacional(id, data) {
    return this.patch(`/viajes/internacionales/${id}`, data);
  }

  async deleteViajeInternacional(id) {
    return this.delete(`/viajes/internacionales/${id}`);
  }

  // Facturación - Cobranzas
  async getCobranzasNacionales() {
    return this.get("/facturacion/cobranzas/nacionales");
  }

  async getCobranzasInternacionales() {
    return this.get("/facturacion/cobranzas/internacionales");
  }

  async updateCobranzaNacional(id, data) {
    return this.patch(`/facturacion/cobranzas/nacionales/${id}`, data);
  }

  async updateCobranzaInternacional(id, data) {
    return this.patch(`/facturacion/cobranzas/internacionales/${id}`, data);
  }

  // Facturación - Pagos
  async getPagosNacionales() {
    return this.get("/facturacion/pagos/nacionales");
  }

  async getPagosInternacionales() {
    return this.get("/facturacion/pagos/internacionales");
  }

  async updatePagoNacional(id, data) {
    return this.patch(`/facturacion/pagos/nacionales/${id}`, data);
  }

  async updatePagoInternacional(id, data) {
    return this.patch(`/facturacion/pagos/internacionales/${id}`, data);
  }

  // Users
  async getUsers() {
    return this.get("/usuarios");
  }

  // Mantenimiento
  async getMantenimiento(vehiculoId) {
    return this.get(`/mantenimiento/${vehiculoId}`);
  }

  async searchMantenimiento(vehiculoId, filters = {}) {
    const params = new URLSearchParams();
    if (filters.fecha) params.append("fecha", filters.fecha);
    if (filters.kmMin) params.append("kmMin", filters.kmMin);
    if (filters.kmMax) params.append("kmMax", filters.kmMax);
    const query = params.toString() ? `?${params.toString()}` : "";
    return this.get(`/mantenimiento/${vehiculoId}/search${query}`);
  }

  async createMantenimiento(vehiculoId, data) {
    return this.post(`/mantenimiento/${vehiculoId}`, data);
  }

  async updateMantenimiento(id, data) {
    return this.patch(`/mantenimiento/${id}`, data);
  }

  async deleteMantenimiento(id) {
    return this.delete(`/mantenimiento/${id}`);
  }
}

export const api = new ApiService();
export default api;
