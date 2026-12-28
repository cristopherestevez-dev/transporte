"use client";

import Skeleton from "@/app/components/ui/Skeleton";
import Button from "@/app/components/ui/Button/button";
import CrudTable from "../components/ui/CrudTable/CrudTable";
import TabsWrapper from "../components/ui/TabsWrapper/TabsWrapper";
import { useState , useEffect } from "react";
import Link from "next/link";
import api from "@/services/api";
import { driverExport } from '@/lib/driverExport.mjs';


// Helper para calcular dias restantes y color
const LicenseBadge = ({ date }) => {
  if (!date) return <span className="text-gray-400">Sin fecha</span>;

  const today = new Date();
  const expirationDate = new Date(date);
  const diffTime = expirationDate - today;
  const daysDiff = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  let colorClass = "bg-green-100 text-green-800";
  
  if (daysDiff <= 60) {
    colorClass = "bg-red-100 text-red-800";
  } else if (daysDiff <= 90) {
    colorClass = "bg-orange-100 text-orange-800";
  } else if (daysDiff <= 120) {
    colorClass = "bg-yellow-100 text-yellow-800";
  }

  return (
    <span className={`px-2 py-1 rounded-full text-xs font-semibold ${colorClass}`}>
      {date} ({daysDiff > 0 ? `${daysDiff} días` : "Vencida"})
    </span>
  );
};

export default function ChoferesList() {
  const [choferes, setChoferes] = useState([]);
  const [camiones, setCamiones] = useState([]);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [dolarRate, setDolarRate] = useState("");
  const [clpRate, setClpRate] = useState("");
  const [saved, setSaved] = useState(false);

  const [ratesError, setRatesError] = useState('');
  const [savingRates, setSavingRates] = useState(false);
  const [loadingRates, setLoadingRates] = useState(true);
  useEffect(() => {
    let active = true;
    api.get('/usuarios/empresa/cotizaciones').then(rates => {
      if (active) { setDolarRate(rates.USD ?? ''); setClpRate(rates.CLP ?? ''); }
    }).catch(error => { if (active) setRatesError(error.message); })
      .finally(() => { if (active) setLoadingRates(false); });
    return () => { active = false; };
  }, []);

  const handleSaveCotizaciones = async () => {
    if (savingRates) return;
    setRatesError(''); setSaved(false);
    const rates = { USD: Number(dolarRate), CLP: Number(clpRate) };
    if (!Object.values(rates).every(rate => Number.isFinite(rate) && rate > 0)) { setRatesError('Ingresá cotizaciones mayores a cero.'); return; }
    setSavingRates(true);
    try {
      const savedRates = await api.patch('/usuarios/empresa/cotizaciones', rates);
      setDolarRate(savedRates.USD); setClpRate(savedRates.CLP); setSaved(true);
      window.dispatchEvent(new Event('exchange-rates-changed'));
    } catch (error) { setRatesError(error.message); }
    finally { setSavingRates(false); }
  };

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        const [choferesData, viajesNac, viajesInt, camionesData] = await Promise.all([
          api.getPage('/choferes').then(result => result.data),
          api.getViajesNacionales(),
          api.getViajesInternacionales(),
          api.getCamiones()
        ]);
        setChoferes(choferesData || []);
        setCamiones(camionesData || []);
        setTrips([...(viajesNac || []), ...(viajesInt || [])]);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  if (loading) {
    return <Skeleton label="Cargando choferes…" />;
  }

  if (error) {
    return <p>Error: {error}</p>;
  }

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* Cotizaciones Panel */}
      <div className="bg-content1 border border-divider rounded-xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-lg font-bold text-foreground">Cotizaciones de Monedas</h2>
          <p className="text-xs text-default-500 mt-1">
            Definí las cotizaciones en pesos argentinos (ARS) para convertir las tarifas en USD y los viáticos en pesos chilenos (CLP).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-foreground/80">1 USD =</span>
            <input
              type="number"
              disabled={loadingRates || savingRates} min="0.000001" step="any" value={dolarRate}
              onChange={(e) => { setDolarRate(e.target.value); setSaved(false); }}
              className="w-24 px-3 py-1.5 border border-divider rounded-lg bg-content2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-right font-medium"
            />
            <span className="text-sm text-default-500">ARS</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-foreground/80">1 CLP =</span>
            <input
              type="number"
              disabled={loadingRates || savingRates} min="0.000001" step="any"
              value={clpRate}
              onChange={(e) => { setClpRate(e.target.value); setSaved(false); }}
              className="w-24 px-3 py-1.5 border border-divider rounded-lg bg-content2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-right font-medium"
            />
            <span className="text-sm text-default-500">ARS</span>
          </div>

          <Button native
            disabled={loadingRates || savingRates} onClick={handleSaveCotizaciones}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/80 transition-colors shadow-sm text-sm"
          >
            {savingRates ? 'Guardando…' : 'Guardar Cotizaciones'}
          </Button>

          {ratesError && <p role="alert" className="text-sm text-danger">{ratesError}</p>}
          {saved && (
            <span className="text-success text-xs font-semibold animate-pulse">
              Guardado en la empresa
            </span>
          )}
        </div>
      </div>

      <TabsWrapper
        tabs={[
          {
            label: "Choferes",
            content: (
              <CrudTable
                title="Choferes"
                allowExport
                prepareExport={async rows => {
                  const [company, trucks] = await Promise.all([api.get('/usuarios/empresa/perfil'), rows.some(row => row.camionId) ? api.getCamiones() : Promise.resolve([])]);
                  return driverExport(company, rows, trucks);
                }}
                key="choferes"
                data={choferes}
                setData={setChoferes}
                apiUrl={`/api/backend/choferes`}
                columns={[
                  { 
                    label: "Nombre", 
                    key: "nombre",
                    render: (value, row) => (
                      <Link href={`/choferes/${row._id}`} className="text-blue-600 hover:underline font-semibold">
                        {value}
                      </Link>
                    )
                  },
                  { label: "DNI", key: "dni" },    
                  { label: "Teléfono", key: "telefono" },
                  { label: "Camión", key: "camionId", filterOptions: camiones.map(({ _id, patente }) => ({ value: _id, label: patente })), exportValue: value => camiones.find(camion => camion._id === value)?.patente || "Sin asignar", render: value => camiones.find(camion => camion._id === value)?.patente || "Sin asignar" },
                  { 
                    label: "Vencimiento Licencia", 
                    key: "licencia",
                    render: (value) => <LicenseBadge date={value} />
                  },
                  { 
                    label: "Viajes Realizados", 
                    key: "_id",
                    exportValue: (value, row) => trips.filter(t =>
                      (t.tipoAsignacion === 'chofer' && t.asignadoId?.toString() === row._id.toString()) ||
                      (t.choferId && t.choferId.toString() === row._id.toString())
                    ).length,
                    render: (value, row) => {
                        const count = trips.filter(t => 
                            (t.tipoAsignacion === 'chofer' && t.asignadoId?.toString() === row._id.toString()) ||
                            (t.choferId && t.choferId.toString() === row._id.toString())
                        ).length;
                        return <span className="font-bold">{count}</span>;
                    }
                  },
                ]}
                formFields={[
                  { label: "Nombre", key: "nombre", required: true },
                  { label: "DNI", key: "dni", required: true },
                  { label: "Teléfono", key: "telefono" },
                  { label: "Camión asignado", key: "camionId", type: "select", options: [{ value: "", label: "Sin asignar" }, ...camiones.map(camion => ({ value: camion._id, label: `${camion.patente} · ${camion.marca} ${camion.modelo}` }))] },
                  {label: "Vencimiento Licencia", key: "licencia", type: "date" , required: true},
                 
                ]}
              />
            ),
          },
       
        ]}
      />
    </div>
  );
}
