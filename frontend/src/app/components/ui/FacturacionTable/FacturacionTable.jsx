"use client";
import { formatTableAmount } from "@/lib/table-amounts.mjs";
import CopyableTableCell from "@/app/components/ui/CopyableTableCell";
import CompanyProfileLink from "@/app/components/CompanyProfileLink";
import { invoiceTypes, invoiceTypeLabel as getTipoComprobanteLabel } from "@/lib/invoice-types.mjs";
import Title from "@/app/components/ui/Title/Title";
import Button from "@/app/components/ui/Button/button";
import { Banknote, CreditCard, FileDown, FileText, Search, Upload, X } from "lucide-react";


import { useState, useMemo, useRef } from "react";

import { AppDialog, DialogHeader, DialogBody, DialogFooter } from "@/app/components/ui/ModalWrapper/AppDialog";
import SelectSearch from "../SelectSearch/Select";
import ComprobanteOperacion from "../ComprobanteOperacion/ComprobanteOperacion";
import FacturaAdjunto from "../FacturaAdjunto/FacturaAdjunto";

export default function FacturacionTable({
  data = [],
  setData,
  title,
  tipo = "cobranzas",
  apiUrl,
}) {
  const [selectedInvoices, setSelectedInvoices] = useState([]);
  const group = selectedInvoices.map(id => data.find(invoice => invoice._id === id)).filter(Boolean);
  const beneficiary = group[0];
  const invoiceBalance = invoice => Math.round((invoice.monto - (invoice.monto_pagado || 0)) * 100) / 100;
  const sameBeneficiary = invoice => !beneficiary || (
    invoice.razon_social.trim().replace(/\s+/g, " ").toLowerCase() === beneficiary.razon_social.trim().replace(/\s+/g, " ").toLowerCase() &&
    invoice.cuit.replace(/\D/g, "") === beneficiary.cuit.replace(/\D/g, "") &&
    invoice.moneda === beneficiary.moneda
  );
  const groupedInvoices = group.map(invoice => ({ ...invoice, importeOrden: invoiceBalance(invoice) }));
  const groupedItem = beneficiary && {
    razon_social: beneficiary.razon_social,
    cuit: beneficiary.cuit,
    moneda: beneficiary.moneda,
    endpoint: apiUrl.split("/facturacion/")[1],
    monto: group.reduce((sum, invoice) => sum + Math.round(invoice.monto * 100), 0) / 100,
    monto_pagado: group.reduce((sum, invoice) => sum + Math.round((invoice.monto_pagado || 0) * 100), 0) / 100,
  };
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const savingRef = useRef(false);
  const persist = async (itemId, updates) => {
    if (savingRef.current) throw new Error("Esperá a que termine el guardado");
    savingRef.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const response = await fetch(`${apiUrl}/${itemId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(updates),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.message || "No se pudo guardar");
      setData(data.map(item => (item._id || item.id) === itemId ? json.data : item));
      return json.data;
    } catch (error) {
      setSaveError(error.message);
      throw error;
    } finally { savingRef.current = false; setSaving(false); }
  };
  const [filters, setFilters] = useState({
    razon_social: "",
    cuit: "",
    fecha: "",
    estado: "",
    monto: "",
    tipo_comprobante: "",
    numero_comprobante: "",
  });
  const fileInputRef = useRef(null);
  const [uploadingItemId, setUploadingItemId] = useState(null);

  // Modal de método de pago
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentItem, setPaymentItem] = useState(null);
  const [metodosPago, setMetodosPago] = useState({
    efectivo: { enabled: false, monto: "" },
    transferencia: { enabled: false, monto: "" },
    cheque: { enabled: false, monto: "" },
  });
  const [cheques, setCheques] = useState([{ numero: "", monto: "" }]);

  // Modal de confirmación para estado final
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [pendingStatusChange, setPendingStatusChange] = useState(null);

  const estadoOptions = [
    { value: "", label: "Todos", color: "text-foreground" },
    { value: "cobrado", label: "Cobrado", color: "text-green-500" },
    { value: "pagado", label: "Pagado", color: "text-green-500" },
    { value: "pago_parcial", label: "Pago Parcial", color: "text-orange-500" },
    { value: "pendiente", label: "Pendiente", color: "text-yellow-500" },
    { value: "vencido", label: "Vencido", color: "text-red-500" },
  ];

  const tipoComprobanteOptions = [{ value: "", label: "Todos" }, ...Object.entries(invoiceTypes).map(([value, label]) => ({ value, label }))];

  const getEstadoColor = (estado) => {
    const opt = estadoOptions.find((o) => o.value === estado);
    return opt ? opt.color : "text-foreground";
  };

  const getEstadoLabel = (estado) => {
    const opt = estadoOptions.find((o) => o.value === estado);
    return opt ? opt.label : estado;
  };

  // Filtrar datos
  const filteredData = useMemo(() => {
    return data.filter((item) => {
      const matchRazon = item.razon_social
        .toLowerCase()
        .includes(filters.razon_social.toLowerCase());
      const matchCuit = item.cuit
        .toLowerCase()
        .includes(filters.cuit.toLowerCase());
      const matchFecha = filters.fecha
        ? item.fecha.includes(filters.fecha)
        : true;
      const matchEstado = filters.estado
        ? item.estado === filters.estado
        : true;
      const matchMonto = filters.monto
        ? item.monto >= parseFloat(filters.monto)
        : true;
      const matchTipoComprobante = filters.tipo_comprobante
        ? item.tipo_comprobante === filters.tipo_comprobante
        : true;
      const matchNumeroComprobante = filters.numero_comprobante
        ? (item.numero_comprobante || "")
            .toLowerCase()
            .includes(filters.numero_comprobante.toLowerCase())
        : true;

      return (
        matchRazon &&
        matchCuit &&
        matchFecha &&
        matchEstado &&
        matchMonto &&
        matchTipoComprobante &&
        matchNumeroComprobante
      );
    });
  }, [data, filters]);

  // Calcular total
  const total = useMemo(() => {
    return filteredData.reduce((acc, item) => acc + item.monto, 0);
  }, [filteredData]);

  // Determinar label del total
  const totalLabel = useMemo(() => {
    if (filters.estado) {
      return `Total ${getEstadoLabel(filters.estado)}`;
    }
    return "Total General";
  }, [filters.estado]);

  const clearFilters = () => {
    setFilters({
      razon_social: "",
      cuit: "",
      fecha: "",
      estado: "",
      monto: "",
      tipo_comprobante: "",
      numero_comprobante: "",
    });
  };

  const hasActiveFilters = Object.values(filters).some((v) => v !== "");

  // Cambiar estado de un item
  const handleEstadoChange = async (itemId, newEstado) => {
    if (savingRef.current) return;
    if (!setData) return;

    const currentItem = data.find((i) => (i._id || i.id) === itemId);
    if (!currentItem) return;

    // Si intenta cambiar de "Pagado" a otra cosa, no permitir (a menos que sea admin o similar, pero por ahora bloqueado)
    if (currentItem.estado === "pagado" && newEstado !== "pagado") {
      alert("No se puede cambiar el estado de una factura ya pagada.");
      return;
    }

    // Si es pagos y el nuevo estado es "pagado", o si es "pago_parcial"
    if (tipo === "pagos" && newEstado === "pagado") {
      // Si ya es pago parcial, abrir modal de pago directamente
      if (currentItem.estado === "pago_parcial") {
        openPaymentModal(currentItem);
        return;
      }

      // Si es pendiente o vencido, pedir confirmación primero
      setPendingStatusChange({ itemId, newEstado });
      setConfirmModalOpen(true);
      return;
    }

    try { await persist(itemId, { estado: newEstado }); } catch { /* Error shown above the table. */ }
  };

  // Función auxiliar para abrir el modal de pago
  const openPaymentModal = (item) => {
    setPaymentItem(item);
    setMetodosPago({
      efectivo: { enabled: false, monto: "" },
      transferencia: { enabled: false, monto: "" },
      cheque: { enabled: false, monto: "" },
    });
    setCheques([{ numero: "", monto: "" }]);
    setPaymentModalOpen(true);
  };

  const confirmStatusChange = async () => {
    if (!pendingStatusChange) return;
    const { itemId, newEstado } = pendingStatusChange;
    const item = data.find((i) => (i._id || i.id) === itemId);

    setConfirmModalOpen(false);
    setPendingStatusChange(null);

    if (newEstado === "pagado") {
      openPaymentModal(item);
    } else {
      try { await persist(itemId, { estado: newEstado }); } catch { /* Error shown above. */ }
    }
  };

  // Toggle método de pago
  const toggleMetodo = (metodo) => {
    setMetodosPago((prev) => ({
      ...prev,
      [metodo]: { ...prev[metodo], enabled: !prev[metodo].enabled },
    }));
  };

  // Actualizar monto de método
  const updateMetodoMonto = (metodo, monto) => {
    setMetodosPago((prev) => ({
      ...prev,
      [metodo]: { ...prev[metodo], monto },
    }));
  };

  // Calcular total ingresado
  const totalIngresado = useMemo(() => {
    let total = 0;
    if (metodosPago.efectivo.enabled)
      total += parseFloat(metodosPago.efectivo.monto) || 0;
    if (metodosPago.transferencia.enabled)
      total += parseFloat(metodosPago.transferencia.monto) || 0;
    if (metodosPago.cheque.enabled) {
      cheques.forEach((c) => (total += parseFloat(c.monto) || 0));
    }
    return Math.round(total * 100) / 100;
  }, [metodosPago, cheques]);

  // Agregar cheque
  const addCheque = () => {
    setCheques([...cheques, { numero: "", monto: "" }]);
  };

  // Eliminar cheque
  const removeCheque = (index) => {
    setCheques(cheques.filter((_, i) => i !== index));
  };

  // Actualizar cheque
  const updateCheque = (index, field, value) => {
    const updated = [...cheques];
    updated[index][field] = value;
    setCheques(updated);
  };

  // Confirmar pago y generar PDF
  const confirmPayment = async () => {
    if (savingRef.current) return;
    if (!paymentItem || !setData) return;

    // Verificar que al menos un método esté habilitado
    const metodosActivos = Object.entries(metodosPago).filter(
      ([_, v]) => v.enabled,
    );
    if (metodosActivos.length === 0) {
      alert("Debe seleccionar al menos un método de pago");
      return;
    }

    const remaining = paymentItem.monto_restante ?? paymentItem.monto;
    if (!Number.isFinite(totalIngresado) || totalIngresado <= 0 || totalIngresado > remaining) {
      setSaveError("El pago debe ser mayor que cero y no superar el saldo pendiente");
      return;
    }
    const invalidMethod = ["efectivo", "transferencia"].some(name => metodosPago[name].enabled && !(Number(metodosPago[name].monto) > 0));
    const invalidCheque = metodosPago.cheque.enabled && cheques.some(c => !c.numero.trim() || !(Number(c.monto) > 0));
    if (invalidMethod || invalidCheque) { setSaveError("Completá los métodos de pago con montos positivos y los números de cheque"); return; }
    // Calcular si es pago parcial
    const esPagoParcial =
      totalIngresado < (paymentItem.monto_restante ?? paymentItem.monto);
    const nuevoEstado = esPagoParcial ? "pago_parcial" : "pagado";
    const montoPagado = Math.round(((paymentItem.monto_pagado || 0) + totalIngresado) * 100) / 100;
    const montoRestante = paymentItem.monto - montoPagado;

    // Crear registro de pago para el historial
    const nuevoPago = {
      fecha: new Date().toLocaleDateString(),
      monto: totalIngresado,
      metodos_pago: { ...metodosPago },
      cheques: metodosPago.cheque.enabled ? [...cheques] : [],
    };

    const historialActualizado = [
      ...(paymentItem.historial_pagos || []),
      nuevoPago,
    ];

    // Generar orden de pago PDF y obtener URL (pasamos el item actualizado con el historial)
    const itemActualizadoParaPDF = {
      ...paymentItem,
      historial_pagos: historialActualizado,
      monto_pagado: montoPagado,
      monto_restante: montoRestante > 0 ? montoRestante : 0,
    };

    try {
      const saved = await persist(paymentItem._id || paymentItem.id, {
        historial_pagos: historialActualizado,
      });
      await generatePaymentOrder(saved, metodosPago, cheques);
    } catch { return; }

    // Cerrar modal
    setPaymentModalOpen(false);
    setPaymentItem(null);
  };

  // Generar orden de pago PDF (duplicado: emisor y receptor)
  const generatePaymentOrder = async (item, metodos, chequesData) => {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF();

    const metodosLabels = {
      efectivo: "Efectivo",
      transferencia: "Transferencia Bancaria",
      cheque: "Cheque",
    };

    // Función para generar una copia
    const generateCopy = (copyType, startY = 0) => {
      const offsetY = startY;

      // Header
      doc.setFillColor(11, 31, 59); // brand-navy
      doc.rect(0, offsetY, 210, 35, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(22);
      doc.text("ORDEN DE PAGO", 105, offsetY + 20, { align: "center" });
      doc.setFontSize(10);
      doc.text(`- ${copyType} -`, 105, offsetY + 30, { align: "center" });

      // Body
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);

      let y = offsetY + 45;
      const addField = (label, value) => {
        doc.setFont(undefined, "bold");
        doc.text(label + ":", 15, y);
        doc.setFont(undefined, "normal");
        doc.text(String(value || "-"), 65, y);
        y += 8;
      };

      addField("Fecha", item.fecha);
      addField("Razón Social", item.razon_social);
      addField("CUIT/CUIL", item.cuit);
      addField(
        "Tipo Comprobante",
        getTipoComprobanteLabel(item.tipo_comprobante),
      );
      addField("Nº Comprobante", item.numero_comprobante || "-");

      // Pagos Anteriores (si existen)
      const pagosAnteriores = item.historial_pagos
        ? item.historial_pagos.slice(0, -1)
        : [];
      if (pagosAnteriores.length > 0) {
        y += 5;
        doc.setFont(undefined, "bold");
        doc.text("PAGOS ANTERIORES REALIZADOS:", 15, y);
        y += 8;

        pagosAnteriores.forEach((pago, pIdx) => {
          doc.setFontSize(8);
          doc.setFont(undefined, "italic");
          doc.text(`Pago del ${pago.fecha}:`, 20, y);
          doc.setFont(undefined, "normal");
          doc.text(`$${pago.monto.toLocaleString()}`, 160, y, {
            align: "right",
          });
          y += 5;
        });
        y += 3;
      }

      // Pago Actual
      y += 5;
      doc.setFontSize(9);
      doc.setFont(undefined, "bold");
      doc.text("PAGO ACTUAL:", 15, y);
      y += 8;

      // Cabecera de tabla
      doc.setFillColor(230, 230, 230);
      doc.rect(15, y - 4, 180, 8, "F");
      doc.text("Método", 20, y);
      doc.text("Monto", 160, y, { align: "right" });
      y += 8;

      doc.setFont(undefined, "normal");

      // Detalles del pago actual
      if (
        metodos.efectivo &&
        metodos.efectivo.enabled &&
        metodos.efectivo.monto
      ) {
        doc.text("Efectivo", 20, y);
        doc.text(
          `$${parseFloat(metodos.efectivo.monto).toLocaleString()}`,
          160,
          y,
          { align: "right" },
        );
        y += 6;
      }

      if (
        metodos.transferencia &&
        metodos.transferencia.enabled &&
        metodos.transferencia.monto
      ) {
        doc.text("Transferencia Bancaria", 20, y);
        doc.text(
          `$${parseFloat(metodos.transferencia.monto).toLocaleString()}`,
          160,
          y,
          { align: "right" },
        );
        y += 6;
      }

      if (
        metodos.cheque &&
        metodos.cheque.enabled &&
        chequesData &&
        chequesData.length > 0
      ) {
        chequesData.forEach((cheque) => {
          if (cheque.numero || cheque.monto) {
            doc.text(`Cheque Nº ${cheque.numero || "-"}`, 20, y);
            doc.text(
              `$${parseFloat(cheque.monto || 0).toLocaleString()}`,
              160,
              y,
              { align: "right" },
            );
            y += 6;
          }
        });
      }

      // Monto total
      y += 5;
      doc.setFillColor(240, 240, 240);
      doc.rect(10, y - 3, 190, 15, "F");
      doc.setFontSize(12);
      doc.setFont(undefined, "bold");
      doc.text("MONTO TOTAL:", 15, y + 6);
      doc.setTextColor(22, 163, 74); // green
      doc.text(`$${item.monto.toLocaleString()}`, 195, y + 6, {
        align: "right",
      });

      // Información de pago parcial si existe
      if (item.monto_pagado !== undefined && item.monto_restante > 0) {
        y += 18;
        doc.setFillColor(255, 237, 213); // bg-orange-100
        doc.rect(10, y - 3, 190, 20, "F");
        doc.setTextColor(194, 65, 12); // text-orange-700
        doc.setFontSize(10);
        doc.setFont(undefined, "bold");
        doc.text("⚠ PAGO PARCIAL", 105, y + 3, { align: "center" });
        doc.setFont(undefined, "normal");
        doc.setFontSize(9);
        doc.text(
          `Monto pagado hasta ahora: $${(item.monto_pagado || 0).toLocaleString()} | Saldo restante: $${item.monto_restante.toLocaleString()}`,
          105,
          y + 12,
          { align: "center" },
        );
        y += 8;
      }

      y += 12;
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(8);
      const estadoLabel = item.monto_restante > 0 ? "PAGO PARCIAL" : "PAGADO";
      doc.text(
        `Estado: ${estadoLabel} | Emisión: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`,
        15,
        y,
      );

      // Líneas de firma
      y += 12;
      doc.setDrawColor(0, 0, 0);
      doc.line(25, y + 15, 85, y + 15);
      doc.line(125, y + 15, 185, y + 15);
      doc.setFontSize(8);
      doc.text("Firma Emisor", 55, y + 22, { align: "center" });
      doc.text("Firma Receptor", 155, y + 22, { align: "center" });

      // Footer
      y += 35;
      doc.setFontSize(7);
      doc.setTextColor(128, 128, 128);
      doc.text(
        "Este documento es una orden de pago generada automáticamente.",
        105,
        y,
        { align: "center" },
      );
    };

    // Generar copia EMISOR (página 1)
    generateCopy("ORIGINAL - EMISOR", 0);

    // Agregar nueva página para el receptor
    doc.addPage();

    // Generar copia RECEPTOR (página 2)
    generateCopy("DUPLICADO - RECEPTOR", 0);

    // Guardar archivo
    doc.save(`orden_pago_${item.numero_comprobante || (item._id || item.id)}.pdf`);

    // Retornar blob URL para visualización posterior
    const pdfBlob = doc.output("blob");
    return URL.createObjectURL(pdfBlob);
  };

  // Manejar subida de PDF (para cobrado)
  const handleFileUpload = (itemId) => {
    setUploadingItemId(itemId);
    fileInputRef.current?.click();
  };

  const onFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (file && uploadingItemId && setData) {
      try {
        if (file.size > 5 * 1024 * 1024 || file.type !== "application/pdf") throw new Error("Elegí un PDF de hasta 5 MB");
        const contents = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
          reader.readAsDataURL(file);
        });
        await persist(uploadingItemId, { orden_pago_pdf: file.name, orden_pago_url: contents });
      } catch (error) { setSaveError(error.message); }
    }
    setUploadingItemId(null);
    e.target.value = "";
  };

  // Generar PDF de recibo de pago (para items ya pagados) - Descargar
  const generatePaymentReceipt = (item) => {
    // Usar metodos_pago si está disponible, sino crear objeto con valores por defecto
    const metodos = item.metodos_pago || {
      efectivo: { enabled: true, monto: item.monto },
      transferencia: { enabled: false, monto: "" },
      cheque: { enabled: false, monto: "" },
    };
    return generatePaymentOrder(item, metodos, item.cheques || []);
  };

  // Visualizar PDF de recibo de pago (abrir en nueva pestaña)
  const viewPaymentOrder = async (item) => {
    const { jsPDF } = await import("jspdf");
    const metodos = item.metodos_pago || {
      efectivo: { enabled: true, monto: item.monto },
      transferencia: { enabled: false, monto: "" },
      cheque: { enabled: false, monto: "" },
    };
    const cheques = item.cheques || [];

    const doc = new jsPDF();

    const metodosLabels = {
      efectivo: "Efectivo",
      transferencia: "Transferencia Bancaria",
      cheque: "Cheque",
    };

    // Función para generar una copia
    const generateCopy = (copyType, startY = 0) => {
      const offsetY = startY;

      // Header
      doc.setFillColor(11, 31, 59);
      doc.rect(0, offsetY, 210, 35, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(22);
      doc.text("ORDEN DE PAGO", 105, offsetY + 20, { align: "center" });
      doc.setFontSize(10);
      doc.text(`- ${copyType} -`, 105, offsetY + 30, { align: "center" });

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);

      let y = offsetY + 45;
      const addField = (label, value) => {
        doc.setFont(undefined, "bold");
        doc.text(label + ":", 15, y);
        doc.setFont(undefined, "normal");
        doc.text(String(value || "-"), 65, y);
        y += 8;
      };

      addField("Fecha", item.fecha);
      addField("Razón Social", item.razon_social);
      addField("CUIT/CUIL", item.cuit);
      addField(
        "Tipo Comprobante",
        getTipoComprobanteLabel(item.tipo_comprobante),
      );
      addField("Nº Comprobante", item.numero_comprobante || "-");

      // Pagos Anteriores (si existen)
      const pagosAnteriores = item.historial_pagos ? item.historial_pagos : [];
      if (pagosAnteriores.length > 0) {
        y += 5;
        doc.setFont(undefined, "bold");
        doc.text("HISTORIAL DE PAGOS:", 15, y);
        y += 8;

        pagosAnteriores.forEach((pago) => {
          doc.setFontSize(8);
          doc.setFont(undefined, "italic");
          doc.text(`Pago del ${pago.fecha}:`, 20, y);
          doc.setFont(undefined, "normal");
          doc.text(`$${pago.monto.toLocaleString()}`, 160, y, {
            align: "right",
          });
          y += 5;
        });
        y += 3;
      }

      // Nota: Para "Visualizar", si ya está pagado o en pago parcial,
      // mostramos el resumen histórico en lugar de un "Pago Actual" duplicado.
      if (
        !metodos.efectivo.enabled &&
        !metodos.transferencia.enabled &&
        !metodos.cheque.enabled
      ) {
        y += 5;
        doc.setFontSize(9);
        doc.setFont(undefined, "bold");
        doc.text("RESUMEN DE SALDOS:", 15, y);
        y += 8;
      } else {
        y += 5;
        doc.setFontSize(9);
        doc.setFont(undefined, "bold");
        doc.text("DETALLE DEL ÚLTIMO PAGO:", 15, y);
        y += 8;

        doc.setFillColor(230, 230, 230);
        doc.rect(15, y - 4, 180, 8, "F");
        doc.text("Método", 20, y);
        doc.text("Monto", 160, y, { align: "right" });
        y += 8;

        doc.setFont(undefined, "normal");

        if (
          metodos.efectivo &&
          metodos.efectivo.enabled &&
          metodos.efectivo.monto
        ) {
          doc.text("Efectivo", 20, y);
          doc.text(
            `$${parseFloat(metodos.efectivo.monto).toLocaleString()}`,
            160,
            y,
            { align: "right" },
          );
          y += 6;
        }

        if (
          metodos.transferencia &&
          metodos.transferencia.enabled &&
          metodos.transferencia.monto
        ) {
          doc.text("Transferencia Bancaria", 20, y);
          doc.text(
            `$${parseFloat(metodos.transferencia.monto).toLocaleString()}`,
            160,
            y,
            { align: "right" },
          );
          y += 6;
        }

        if (
          metodos.cheque &&
          metodos.cheque.enabled &&
          cheques &&
          cheques.length > 0
        ) {
          cheques.forEach((cheque) => {
            if (cheque.numero || cheque.monto) {
              doc.text(`Cheque Nº ${cheque.numero || "-"}`, 20, y);
              doc.text(
                `$${parseFloat(cheque.monto || 0).toLocaleString()}`,
                160,
                y,
                { align: "right" },
              );
              y += 6;
            }
          });
        }
      }

      y += 5;
      doc.setFillColor(240, 240, 240);
      doc.rect(10, y - 3, 190, 15, "F");
      doc.setFontSize(12);
      doc.setFont(undefined, "bold");
      doc.text("MONTO TOTAL:", 15, y + 6);
      doc.setTextColor(22, 163, 74);
      doc.text(`$${item.monto.toLocaleString()}`, 195, y + 6, {
        align: "right",
      });

      // Información de pago parcial si existe
      if (item.monto_pagado !== undefined && item.monto_restante > 0) {
        y += 18;
        doc.setFillColor(255, 237, 213); // bg-orange-100
        doc.rect(10, y - 3, 190, 20, "F");
        doc.setTextColor(194, 65, 12); // text-orange-700
        doc.setFontSize(10);
        doc.setFont(undefined, "bold");
        doc.text("⚠ PAGO PARCIAL", 105, y + 3, { align: "center" });
        doc.setFont(undefined, "normal");
        doc.setFontSize(9);
        doc.text(
          `Monto pagado hasta ahora: $${(item.monto_pagado || 0).toLocaleString()} | Saldo restante: $${item.monto_restante.toLocaleString()}`,
          105,
          y + 12,
          { align: "center" },
        );
        y += 8;
      }

      y += 12;
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(8);
      const estadoLabel = item.monto_restante > 0 ? "PAGO PARCIAL" : "PAGADO";
      doc.text(
        `Estado: ${estadoLabel} | Emisión: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`,
        15,
        y,
      );

      y += 12;
      doc.setDrawColor(0, 0, 0);
      doc.line(25, y + 15, 85, y + 15);
      doc.line(125, y + 15, 185, y + 15);
      doc.setFontSize(8);
      doc.text("Firma Emisor", 55, y + 22, { align: "center" });
      doc.text("Firma Receptor", 155, y + 22, { align: "center" });

      y += 35;
      doc.setFontSize(7);
      doc.setTextColor(128, 128, 128);
      doc.text(
        "Este documento es una orden de pago generada automáticamente.",
        105,
        y,
        { align: "center" },
      );
    };

    generateCopy("ORIGINAL - EMISOR", 0);
    doc.addPage();
    generateCopy("DUPLICADO - RECEPTOR", 0);

    // Abrir en nueva pestaña en lugar de descargar
    const pdfBlob = doc.output("blob");
    const pdfUrl = URL.createObjectURL(pdfBlob);
    window.open(pdfUrl, "_blank");
  };

  return (
    <div className="bg-content1 rounded-lg shadow border border-divider overflow-hidden">
      {saveError && <p role="alert" className="p-3 text-danger">{saveError}</p>}
      {/* Hidden file input */}
      <input
        type="file"
        ref={fileInputRef}
        accept=".pdf"
        onChange={onFileSelected}
        className="hidden"
      />

      {/* Modal de método de pago */}
      <AppDialog
        isOpen={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        size="md"
        backdrop="blur"
      >

          <DialogHeader className="flex flex-col gap-1 bg-brand-navy text-white">
            <span className="text-xl">Registrar Pago</span>
            {paymentItem && (
              <span className="text-sm font-normal opacity-80">
                {paymentItem.razon_social} - $
                {paymentItem.monto?.toLocaleString()}
              </span>
            )}
          </DialogHeader>
          <DialogBody className="py-6">
            {/* Instrucciones */}
            <p className="text-sm text-default-500 mb-4">
              Seleccione los métodos de pago y complete los montos
              correspondientes.
            </p>

            {/* Efectivo */}
            <div
              className={`p-3 rounded-lg border-2 mb-3 transition-all ${
                metodosPago.efectivo.enabled
                  ? "border-brand-navy bg-brand-navy/5"
                  : "border-divider"
              }`}
            >
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-3 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={metodosPago.efectivo.enabled}
                    onChange={() => toggleMetodo("efectivo")}
                    className="w-4 h-4 accent-brand-navy"
                  />
                  <Banknote
                    size={22}
                    className={
                      metodosPago.efectivo.enabled
                        ? "text-primary"
                        : "text-default-400"
                    }
                  />
                  <span
                    className={`font-medium ${metodosPago.efectivo.enabled ? "text-primary" : "text-foreground"}`}
                  >
                    Efectivo
                  </span>
                </label>
                {metodosPago.efectivo.enabled && (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      placeholder="Monto"
                      value={metodosPago.efectivo.monto}
                      onChange={(e) =>
                        updateMetodoMonto("efectivo", e.target.value)
                      }
                      className="w-28 px-3 py-1 text-sm border border-divider rounded-md bg-content1 text-foreground focus:outline-none focus:ring-2 focus:ring-brand-navy text-right"
                    />
                    <Button native
                      type="button"
                      onClick={() => {
                        const totalADeber =
                          paymentItem?.monto_restante ??
                          paymentItem?.monto ??
                          0;
                        const otrosMetodos =
                          (metodosPago.transferencia.enabled
                            ? parseFloat(metodosPago.transferencia.monto) || 0
                            : 0) +
                          (metodosPago.cheque.enabled
                            ? cheques.reduce(
                                (acc, c) => acc + (parseFloat(c.monto) || 0),
                                0,
                              )
                            : 0);
                        updateMetodoMonto(
                          "efectivo",
                          String(Math.max(0, totalADeber - otrosMetodos)),
                        );
                      }}
                      className="px-2 py-1 text-xs bg-brand-navy text-white rounded hover:bg-brand-navy/80 transition"
                      title="Poner el total"
                    >
                      Total
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Transferencia */}
            <div
              className={`p-3 rounded-lg border-2 mb-3 transition-all ${
                metodosPago.transferencia.enabled
                  ? "border-brand-navy bg-brand-navy/5"
                  : "border-divider"
              }`}
            >
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-3 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={metodosPago.transferencia.enabled}
                    onChange={() => toggleMetodo("transferencia")}
                    className="w-4 h-4 accent-brand-navy"
                  />
                  <CreditCard
                    size={22}
                    className={
                      metodosPago.transferencia.enabled
                        ? "text-primary"
                        : "text-default-400"
                    }
                  />
                  <span
                    className={`font-medium ${metodosPago.transferencia.enabled ? "text-primary" : "text-foreground"}`}
                  >
                    Transferencia
                  </span>
                </label>
                {metodosPago.transferencia.enabled && (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      placeholder="Monto"
                      value={metodosPago.transferencia.monto}
                      onChange={(e) =>
                        updateMetodoMonto("transferencia", e.target.value)
                      }
                      className="w-28 px-3 py-1 text-sm border border-divider rounded-md bg-content1 text-foreground focus:outline-none focus:ring-2 focus:ring-brand-navy text-right"
                    />
                    <Button native
                      type="button"
                      onClick={() => {
                        const totalADeber =
                          paymentItem?.monto_restante ??
                          paymentItem?.monto ??
                          0;
                        const otrosMetodos =
                          (metodosPago.efectivo.enabled
                            ? parseFloat(metodosPago.efectivo.monto) || 0
                            : 0) +
                          (metodosPago.cheque.enabled
                            ? cheques.reduce(
                                (acc, c) => acc + (parseFloat(c.monto) || 0),
                                0,
                              )
                            : 0);
                        updateMetodoMonto(
                          "transferencia",
                          String(Math.max(0, totalADeber - otrosMetodos)),
                        );
                      }}
                      className="px-2 py-1 text-xs bg-brand-navy text-white rounded hover:bg-brand-navy/80 transition"
                      title="Poner el total"
                    >
                      Total
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Cheque */}
            <div
              className={`p-3 rounded-lg border-2 mb-3 transition-all ${
                metodosPago.cheque.enabled
                  ? "border-brand-navy bg-brand-navy/5"
                  : "border-divider"
              }`}
            >
              <div className="flex items-center">
                <label className="flex items-center gap-3 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={metodosPago.cheque.enabled}
                    onChange={() => toggleMetodo("cheque")}
                    className="w-4 h-4 accent-brand-navy"
                  />
                  <FileText
                    size={22}
                    className={
                      metodosPago.cheque.enabled
                        ? "text-primary"
                        : "text-default-400"
                    }
                  />
                  <span
                    className={`font-medium ${metodosPago.cheque.enabled ? "text-primary" : "text-foreground"}`}
                  >
                    Cheque
                  </span>
                </label>
              </div>

              {/* Detalle de cheques */}
              {metodosPago.cheque.enabled && (
                <div className="mt-4 ml-8 space-y-3">
                  {cheques.map((cheque, index) => (
                    <div key={index} className="flex gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Nº Cheque"
                        value={cheque.numero}
                        onChange={(e) =>
                          updateCheque(index, "numero", e.target.value)
                        }
                        className="flex-1 px-3 py-2 text-sm border border-divider rounded-md bg-content1 text-foreground focus:outline-none focus:ring-2 focus:ring-brand-navy"
                      />
                      <input
                        type="number"
                        placeholder="Monto"
                        value={cheque.monto}
                        onChange={(e) =>
                          updateCheque(index, "monto", e.target.value)
                        }
                        className="w-24 px-3 py-2 text-sm border border-divider rounded-md bg-content1 text-foreground focus:outline-none focus:ring-2 focus:ring-brand-navy text-right"
                      />
                      <Button native
                        type="button"
                        onClick={() => {
                          const totalADeber =
                            paymentItem?.monto_restante ??
                            paymentItem?.monto ??
                            0;
                          const otrosMetodos =
                            (metodosPago.efectivo.enabled
                              ? parseFloat(metodosPago.efectivo.monto) || 0
                              : 0) +
                            (metodosPago.transferencia.enabled
                              ? parseFloat(metodosPago.transferencia.monto) || 0
                              : 0) +
                            cheques.reduce(
                              (acc, c, i) =>
                                acc +
                                (i !== index ? parseFloat(c.monto) || 0 : 0),
                              0,
                            );
                          updateCheque(
                            index,
                            "monto",
                            String(Math.max(0, totalADeber - otrosMetodos)),
                          );
                        }}
                        className="px-2 py-1 text-xs bg-brand-navy text-white rounded hover:bg-brand-navy/80 transition"
                        title="Poner el total"
                      >
                        Total
                      </Button>
                      {cheques.length > 1 && (
                        <Button aria-label="Quitar cheque" native
                          onClick={() => removeCheque(index)}
                          className="p-1 text-red-500 hover:text-red-700 transition"
                        >
                          <X size={18} />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button native
                    onClick={addCheque}
                    className="text-sm text-primary font-medium hover:underline"
                  >
                    + Agregar cheque
                  </Button>
                </div>
              )}
            </div>

            {/* Resumen de totales */}
            <div className="mt-4 p-3 bg-content2 rounded-lg">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm text-default-500">
                  Total ingresado:
                </span>
                <span
                  className={`font-bold ${totalIngresado === (paymentItem?.monto_restante ?? paymentItem?.monto) ? "text-green-600" : "text-foreground"}`}
                >
                  ${totalIngresado.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-default-500">
                  {paymentItem?.monto_restante
                    ? "Monto restante:"
                    : "Monto a pagar:"}
                </span>
                <span className="font-bold text-primary">
                  $
                  {(
                    paymentItem?.monto_restante ?? paymentItem?.monto
                  )?.toLocaleString()}
                </span>
              </div>
              {paymentItem?.monto_pagado > 0 && (
                <div className="flex justify-between items-center mt-1">
                  <span className="text-sm text-default-500">Ya pagado:</span>
                  <span className="font-bold text-green-600">
                    ${paymentItem.monto_pagado.toLocaleString()}
                  </span>
                </div>
              )}
              {totalIngresado !==
                (paymentItem?.monto_restante ?? paymentItem?.monto) &&
                totalIngresado > 0 && (
                  <div className="flex justify-between items-center mt-2 pt-2 border-t border-divider">
                    <span className="text-sm text-default-500">
                      Diferencia:
                    </span>
                    <span
                      className={`font-bold ${totalIngresado > (paymentItem?.monto_restante ?? paymentItem?.monto) ? "text-yellow-600" : "text-red-600"}`}
                    >
                      $
                      {Math.abs(
                        (paymentItem?.monto_restante ?? paymentItem?.monto) -
                          totalIngresado,
                      ).toLocaleString()}
                    </span>
                  </div>
                )}
              {totalIngresado > 0 &&
                totalIngresado <
                  (paymentItem?.monto_restante ?? paymentItem?.monto) && (
                  <div className="mt-2 p-2 bg-orange-500/15 text-orange-500 rounded text-sm text-center">
                    ⚠️ Pago parcial: quedará un saldo de $
                    {(
                      (paymentItem?.monto_restante ?? paymentItem?.monto) -
                      totalIngresado
                    ).toLocaleString()}
                  </div>
                )}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="light" onPress={() => setPaymentModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-brand-navy text-white hover:bg-brand-navy/80"
              isDisabled={saving}
              isLoading={saving}
              onPress={confirmPayment}
            >
              Confirmar y Generar Orden
            </Button>
          </DialogFooter>

      </AppDialog>

      {/* Header */}
      <div className="px-4 py-3 border-b border-divider flex justify-between items-center">
        <h3 className="text-lg font-bold text-foreground">{title}</h3>
        {hasActiveFilters && (
          <Button native
            onClick={clearFilters}
            className="flex items-center gap-1 text-sm text-secondary hover:text-secondary/80 transition"
          >
            <X size={16} /> Limpiar filtros
          </Button>
        )}
      </div>

      {tipo === "pagos" && group.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-divider px-4 py-3 text-sm">
          <span>{group.length} factura(s) de {beneficiary.razon_social}</span>
          <Button native type="button" onClick={() => setSelectedInvoices([])} className="inline-flex min-h-10 items-center justify-center rounded-lg px-4 py-2 font-medium text-primary hover:bg-primary/10">Limpiar selección</Button>
          {group.length > 1 && <ComprobanteOperacion item={groupedItem} invoices={groupedInvoices} onChange={saved => {
            const updates = new Map(saved.map(invoice => [invoice._id, invoice]));
            setData(data.map(invoice => updates.get(invoice._id) || invoice));
            setSelectedInvoices([]);
          }} />}
        </div>
      )}
      {/* Filters */}
      <div className="px-4 py-3 bg-content2 border-b border-divider grid grid-cols-1 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-default-400"
            size={16}
          />
          <input
            type="text"
            placeholder="Razón Social"
            value={filters.razon_social}
            onChange={(e) =>
              setFilters({ ...filters, razon_social: e.target.value })
            }
            className="w-full pl-9 pr-3 py-2 text-sm border border-divider rounded-md bg-content1 text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
          />
        </div>
        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-default-400"
            size={16}
          />
          <input
            type="text"
            placeholder="CUIT/CUIL"
            value={filters.cuit}
            onChange={(e) => setFilters({ ...filters, cuit: e.target.value })}
            className="w-full pl-9 pr-3 py-2 text-sm border border-divider rounded-md bg-content1 text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
          />
        </div>
        <input
          type="date"
          value={filters.fecha}
          onChange={(e) => setFilters({ ...filters, fecha: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-divider rounded-md bg-content1 text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
        />
        {(() => {
          const options = tipoComprobanteOptions.map((opt) => ({
            label: opt.label,
            value: opt.value,
          }));
          const selectedOption = options.find((opt) => opt.value === filters.tipo_comprobante) || options[0];
          return (
            <SelectSearch
              options={options}
              selectedOption={selectedOption}
              onOptionChange={(opt) =>
                setFilters({ ...filters, tipo_comprobante: opt.value })
              }
              className="w-full h-[38px] text-sm border-divider"
            />
          );
        })()}
        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-default-400"
            size={16}
          />
          <input
            type="text"
            placeholder="Nº Comprobante"
            value={filters.numero_comprobante}
            onChange={(e) =>
              setFilters({ ...filters, numero_comprobante: e.target.value })
            }
            className="w-full pl-9 pr-3 py-2 text-sm border border-divider rounded-md bg-content1 text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
          />
        </div>
        {(() => {
          const options = estadoOptions.map((opt) => ({
            label: opt.label,
            value: opt.value,
          }));
          const selectedOption = options.find((opt) => opt.value === filters.estado) || options[0];
          return (
            <SelectSearch
              options={options}
              selectedOption={selectedOption}
              onOptionChange={(opt) =>
                setFilters({ ...filters, estado: opt.value })
              }
              className="w-full h-[38px] text-sm border-divider"
            />
          );
        })()}
        <input
          type="number"
          placeholder="Monto mínimo"
          value={filters.monto}
          onChange={(e) => setFilters({ ...filters, monto: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-divider rounded-md bg-content1 text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
        />
      </div>

      {/* Table */}
      <div className="table-frame">
        <table className="w-full border-collapse">
          <thead className="bg-brand-navy">
            <tr>
              {tipo === "pagos" && <th scope="col" className="px-3 text-white"><span className="sr-only">Seleccionar para pago agrupado</span></th>}
              <th className="px-4 py-3 text-left text-sm font-semibold text-white uppercase">
                Fecha
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-white uppercase">
                Tipo Comp.
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-white uppercase">
                Nº Comp.
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-white uppercase">
                Razón Social
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-white uppercase">
                CUIT/CUIL
              </th>
              <th className="px-4 py-3 text-center text-sm font-semibold text-white uppercase">
                Estado
              </th>
              <th className="px-4 py-3 text-right text-sm font-semibold text-white uppercase">
                Monto
              </th>
              <th className="px-4 py-3 text-center text-sm font-semibold text-white uppercase">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredData.length === 0 ? (
              <tr>
                <CopyableTableCell
                  colSpan={tipo === 'pagos' ? 9 : 8}
                  className="px-4 py-8 text-center text-default-500"
                >
                  No se encontraron registros
                </CopyableTableCell>
              </tr>
            ) : (
              filteredData.map((item) => (
                <tr
                  key={(item._id || item.id)}
                  className="bg-content1 hover:bg-content2 transition-colors border-b border-divider"
                >
                  {tipo === "pagos" && <CopyableTableCell className="px-3">
                    <Title content="Para agrupar, seleccioná facturas pendientes con la misma razón social, CUIT y moneda"><input type="checkbox" aria-label={`Seleccionar factura ${item.numero_comprobante}`}

                      checked={selectedInvoices.includes(item._id)}
                      disabled={!item._id || !item.moneda || item.estado === "pagado" || invoiceBalance(item) <= 0 || !sameBeneficiary(item) || (group.length >= 50 && !selectedInvoices.includes(item._id))}
                      onChange={event => {
                        const checked = event.target.checked;
                        setSelectedInvoices(previous => checked ? [...previous, item._id] : previous.filter(id => id !== item._id));
                      }} /></Title>
                  </CopyableTableCell>}
                  <CopyableTableCell className="px-4 py-3 text-sm text-foreground">
                    {item.fecha}
                  </CopyableTableCell>
                  <CopyableTableCell className="px-4 py-3 text-sm text-foreground">
                    {getTipoComprobanteLabel(item.tipo_comprobante)}
                  </CopyableTableCell>
                  <CopyableTableCell className="px-4 py-3 text-sm text-foreground font-mono">
                    {item.numero_comprobante || "-"}
                  </CopyableTableCell>
                  <CopyableTableCell className="px-4 py-3 text-sm text-foreground font-medium">
                    <CompanyProfileLink invoice={item} direction={tipo === "pagos" ? "recibida" : "emitida"} />
                  </CopyableTableCell>
                  <CopyableTableCell className="px-4 py-3 text-sm text-foreground">
                    {item.cuit}
                  </CopyableTableCell>
                  <CopyableTableCell className="px-4 py-3 text-center">
                    <div className="mx-auto w-[264px]">
                    {(() => {
                      const options = [];
                      if (item.estado === "pendiente") options.push({ label: "Pendiente", value: "pendiente", color: "text-yellow-600" });
                      if (item.estado === "vencido") options.push({ label: "Vencido", value: "vencido", color: "text-red-600" });
                      if (item.estado === "pago_parcial") options.push({ label: "Pago Parcial", value: "pago_parcial", color: "text-orange-600" });

                      if (tipo === "cobranzas") {
                        if (item.estado !== "pagado" && item.estado !== "cobrado") {
                          options.push({ label: "Cobrado", value: "cobrado", color: "text-green-600" });
                        }
                      } else {
                        if (item.estado !== "pagado") {
                          options.push({ label: "Pagado", value: "pagado", color: "text-green-600" });
                        }
                      }

                      if (item.estado === "pagado") options.push({ label: "Pagado", value: "pagado", color: "text-green-600" });
                      if (item.estado === "cobrado") options.push({ label: "Cobrado", value: "cobrado", color: "text-green-600" });

                      const selectedOption = options.find((opt) => opt.value === item.estado) || options[0];
                      const disabled = saving || !setData || item.estado === "pagado" || item.estado === "cobrado";

                      return (
                        <ComprobanteOperacion item={{ ...item, endpoint: apiUrl.split("/facturacion/")[1] }} onChange={saved => setData(data.map(row => (row._id || row.id) === (item._id || item.id) ? { ...row, ...saved } : row))} />
                      );
                    })()}

                    {/* Indicador visual de vencimiento debajo del select */}
                    {(() => {
                      if (item.estado === "pagado" || item.estado === "cobrado")
                        return null;

                      const fechaEmision = new Date(
                        (item.fecha || "") + "T00:00:00",
                      );
                      const plazo = item.plazo || 30;
                      const vencimiento = new Date(fechaEmision);
                      vencimiento.setDate(fechaEmision.getDate() + plazo);

                      const today = new Date();
                      today.setHours(0, 0, 0, 0);

                      const timeDiff = vencimiento - today;
                      const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24));
                      const isExpired = daysDiff < 0;
                      const isNear = daysDiff >= 0 && daysDiff <= 5;

                      if (!isExpired && !isNear) return null;

                      return (
                        <div className="flex flex-col items-center mt-1 w-36">
                          <span
                            className={`text-[9px] font-bold ${isExpired ? "text-red-600" : "text-orange-500"}`}
                          >
                            {isExpired ? "VENCIDO" : "POR VENCER"}
                          </span>
                          <span className="text-[9px] text-default-400 leading-tight">
                            {vencimiento.toLocaleDateString()}
                          </span>
                        </div>
                      );
                    })()}
                    </div>
                  </CopyableTableCell>
                  <CopyableTableCell className="app-table-amount px-4 py-3">
                    {item.estado === "pago_parcial" && item.monto_restante ? (
                      <div>
                        <span className="text-orange-600">
                          {formatTableAmount(item.monto_restante, item.moneda)}
                        </span>
                        <span className="text-xs text-default-500 block">
                          (pagado: {formatTableAmount(item.monto_pagado || 0, item.moneda)})
                        </span>
                      </div>
                    ) : (
                      formatTableAmount(item.monto, item.moneda)
                    )}
                  </CopyableTableCell>
                  <CopyableTableCell className="px-4 py-3 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <div><p className="text-[10px] text-default-500">Factura</p><FacturaAdjunto item={{ ...item, endpoint: apiUrl.split("/facturacion/")[1] }} onChange={archivoFactura => setData(data.map(row => (row._id || row.id) === (item._id || item.id) ? { ...row, archivoFactura } : row))} /></div>
                      <div><p className="text-[10px] text-default-500">Comprobante</p><FacturaAdjunto tipo="comprobante" item={{ ...item, endpoint: apiUrl.split("/facturacion/")[1] }} onChange={archivoPago => setData(data.map(row => (row._id || row.id) === (item._id || item.id) ? { ...row, archivoPago } : row))} /></div>
                    </div>
                  </CopyableTableCell>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Total */}
      <div className="px-4 py-4 bg-content2 border-t border-divider flex justify-end items-center gap-4">
        <span className="text-sm font-medium text-default-500">
          {totalLabel}:
        </span>
        <span className="text-xl font-bold text-primary">
          ${total.toLocaleString()}
        </span>
      </div>
      {/* Modal de confirmación para estado FINAL */}
      <AppDialog
        isOpen={confirmModalOpen}
        onOpenChange={setConfirmModalOpen}
        backdrop="blur"
      >

          <DialogHeader className="flex flex-col gap-1 text-red-600">
            ⚠ Confirmar Estado Final
          </DialogHeader>
          <DialogBody>
            <p className="text-foreground">
              Si cambia el estado a{" "}
              <span className="font-bold text-green-600">Pagado</span>, no podrá
              volver a cambiar el estado de esta factura.
            </p>
            <p className="text-sm text-default-500 mt-2">
              Esto asegura que no se generen duplicados de órdenes de pago y que
              el registro sea definitivo.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button
              variant="light"
              onPress={() => {
                setConfirmModalOpen(false);
                setPendingStatusChange(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              className="bg-brand-navy text-white"
              onPress={confirmStatusChange}
            >
              Confirmar y Continuar
            </Button>
          </DialogFooter>

      </AppDialog>
    </div>
  );
}
