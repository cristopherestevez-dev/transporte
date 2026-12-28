"use client";
import dynamic from "next/dynamic";
import LoadingSection from "@/app/components/ui/LoadingSection";
import { CompanyProfileLinksProvider } from "@/app/components/CompanyProfileLink";


import { Banknote, TrendingDown, TrendingUp } from "lucide-react";


import { useState, useEffect } from "react";
import { AppTabs, AppTab } from "@/app/components/ui/TabsWrapper/AppTabs";


import TabsWrapper from "@/app/components/ui/TabsWrapper/TabsWrapper";

import { loadBillingSection } from "@/lib/load-billing-section.mjs";
import api from "@/services/api";
import { useAuth } from "@/app/contexts/AuthContext";

const ChoferProfile = dynamic(() => import('@/app/views/ChoferProfile'), { loading: () => <LoadingSection variant="profile" /> });
const PlanillasChofer = dynamic(() => import('@/app/components/ui/PlanillasChofer'), { loading: () => <LoadingSection variant="list" /> });
const FacturacionTable = dynamic(() => import('@/app/components/ui/FacturacionTable/FacturacionTable'), { loading: () => <LoadingSection /> });
const Balance = dynamic(() => import('@/app/views/Balance'), { loading: () => <LoadingSection variant="dashboard" /> });



function PlanillasAdministracion({ onClosed }) {
  const [choferes, setChoferes] = useState([]);
  const [choferId, setChoferId] = useState("");
  const [error, setError] = useState("");
  const chofer = choferes.find(item => item._id === choferId);

  return (
    <details className="rounded-[10px] border border-divider bg-content1 p-4"
      onToggle={event => {
        if (event.currentTarget.open && !choferes.length) {
          api.get("/planillas-chofer/choferes").then(setChoferes).catch(error => setError(error.message));
        }
      }}>
      <summary className="cursor-pointer font-semibold">Cerrar planilla de chofer</summary>
      <label className="mt-3 grid max-w-sm gap-1 text-sm">
        Chofer
        <select value={choferId} onChange={event => setChoferId(event.target.value)}
          className="rounded-[10px] border border-divider bg-content1 p-2">
          <option value="">Seleccioná un chofer</option>
          {choferes.map(item => <option key={item._id} value={item._id}>{item.nombre}</option>)}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {chofer && <ChoferProfile key={choferId} embeddedDriver={chofer} onClosed={onClosed} />}
    </details>
  );
}

export default function Facturacion({ notificationTab, notificationScope }) {
  const { perfil } = useAuth();
  const [planillasRevision, setPlanillasRevision] = useState(0);
  const [facturacion, setFacturacion] = useState({ cobranzas: {}, pagos: {} });
  const [loading, setLoading] = useState(notificationTab === "cobranzas" || notificationTab === "pagos");
  const [fetchError, setFetchError] = useState("");
  const [requestRevision, setRequestRevision] = useState(0);
  const [activeTab, setActiveTab] = useState(["cobranzas", "pagos"].includes(notificationTab) ? notificationTab : "balance");
  useEffect(() => {
    if (['cobranzas', 'pagos', 'balance'].includes(notificationTab)) setActiveTab(notificationTab);
  }, [notificationTab, notificationScope]);

  useEffect(() => {
    let active = true;
    if (activeTab === 'balance') { setLoading(false); setFetchError(''); return; }
    setLoading(true); setFetchError('');
    loadBillingSection(api, activeTab).then(({ nacionales, internacionales }) => {
      if (!active) return;
      const processExpirations = (items = []) => items.map(item => {
        if (['pagado', 'cobrado'].includes(item.estado)) return item;
        const due = new Date(item.fecha + 'T00:00:00');
        due.setDate(due.getDate() + (item.plazo ?? 30));
        const today = new Date(); today.setHours(0, 0, 0, 0);
        return today > due ? { ...item, estado: 'vencido' } : item;
      });
      setFacturacion(previous => ({ ...previous, [activeTab]: { nacionales: processExpirations(nacionales), internacionales: processExpirations(internacionales) } }));
    }).catch(error => { if (active) setFetchError(error.message || 'No se pudo cargar la sección.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [activeTab, requestRevision]);

  // Tabs para Cobranzas Nacionales/Internacionales
  const cobranzasTabs = [
    {
      label: "Nacionales",
      content: (
        <FacturacionTable
          data={facturacion?.cobranzas?.nacionales || []}
          setData={(newData) =>
            setFacturacion((prev) => ({
              ...prev,
              cobranzas: { ...prev.cobranzas, nacionales: newData },
            }))
          }
          title="Cobranzas Nacionales"
          tipo="cobranzas"
          apiUrl={`/api/backend/facturacion/cobranzas/nacionales`}
        />
      ),
    },
    {
      label: "Internacionales",
      content: (
        <FacturacionTable
          data={facturacion?.cobranzas?.internacionales || []}
          setData={(newData) =>
            setFacturacion((prev) => ({
              ...prev,
              cobranzas: { ...prev.cobranzas, internacionales: newData },
            }))
          }
          title="Cobranzas Internacionales"
          tipo="cobranzas"
          apiUrl={`/api/backend/facturacion/cobranzas/internacionales`}
        />
      ),
    },
  ];

  // Tabs para Pagos Nacionales/Internacionales
  const pagosTabs = [
    {
      label: "Nacionales",
      content: (
        <FacturacionTable
          data={facturacion?.pagos?.nacionales || []}
          setData={(newData) =>
            setFacturacion((prev) => ({
              ...prev,
              pagos: { ...prev.pagos, nacionales: newData },
            }))
          }
          title="Pagos Nacionales"
          tipo="pagos"
          apiUrl={`/api/backend/facturacion/pagos/nacionales`}
        />
      ),
    },
    {
      label: "Internacionales",
      content: (
        <FacturacionTable
          data={facturacion?.pagos?.internacionales || []}
          setData={(newData) =>
            setFacturacion((prev) => ({
              ...prev,
              pagos: { ...prev.pagos, internacionales: newData },
            }))
          }
          title="Pagos Internacionales"
          tipo="pagos"
          apiUrl={`/api/backend/facturacion/pagos/internacionales`}
        />
      ),
    },
  ];

  return (
    <CompanyProfileLinksProvider><div className="w-full min-w-0 bg-background min-h-screen transition-colors duration-300">
      {/* Header */}
      <div className="mb-6 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Facturación y balance</h1>
          <p className="text-default-500 mt-1">
            Gestión de cobranzas, pagos y balance financiero
          </p>
        </div>
      </div>

      {fetchError && <p role="alert" className="text-danger">{fetchError} <button type="button" className="underline" onClick={() => setRequestRevision(value => value + 1)}>Reintentar</button></p>}
      {/* Main Tabs */}
      <AppTabs
        selectedKey={activeTab}
        onSelectionChange={setActiveTab}
        variant="underlined"
        classNames={{
          tabList: "gap-6 w-full border-b border-divider pb-0",
          cursor: "bg-secondary",
          tab: "app-tab group px-0 h-12",
          tabContent: "group-data-[selected]:text-secondary font-semibold",
        }}
      >
        {/* Balance Tab */}
        <AppTab
          key="balance" id="balance"
          title={
            <div className="flex items-center gap-2">
              <Banknote size={20} />
              <span>Balance</span>
            </div>
          }
        >
          <div className="pt-6">
            <Balance embedded onManagePayments={() => setActiveTab('pagos')} />
          </div>
        </AppTab>

        {/* Cobranzas Tab */}
        <AppTab
          key="cobranzas" id="cobranzas"
          title={
            <div className="flex items-center gap-2">
              <TrendingUp size={20} />
              <span>Cobranzas</span>
            </div>
          }
        >
          <div className="pt-6">
            {activeTab === 'cobranzas' && loading ? <LoadingSection label="Cargando cobranzas…" /> : <TabsWrapper key={notificationScope} tabs={cobranzasTabs} initialTab={notificationScope === 'internacional' ? 1 : 0} />}
          </div>
        </AppTab>

        {/* Pagos Tab */}
        <AppTab
          key="pagos" id="pagos"
          title={
            <div className="flex items-center gap-2">
              <TrendingDown size={20} />
              <span>Pagos</span>
            </div>
          }
        >
          <div className="pt-6">
            {activeTab === 'pagos' && loading ? <LoadingSection label="Cargando pagos…" /> : <TabsWrapper key={notificationScope} tabs={pagosTabs} initialTab={notificationScope === 'internacional' ? 1 : 0} />}
          </div>
        </AppTab>
      </AppTabs>
      {perfil === "operador_administrativo" ? <PlanillasAdministracion onClosed={() => setPlanillasRevision(value => value + 1)} /> : null}
      {["operador_administrativo", "operador_logistico"].includes(perfil) && <PlanillasChofer revision={planillasRevision} onReopened={() => setPlanillasRevision(value => value + 1)} />}
</div></CompanyProfileLinksProvider>
  );
}
