"use client";
import dynamic from "next/dynamic";
import { TableSkeletonRows } from "@/app/components/ui/Skeleton";
import LoadingSection from "@/app/components/ui/LoadingSection";
import useFinancialRevision from "@/hooks/useFinancialRevision";
import CopyableTableCell from "@/app/components/ui/CopyableTableCell";
import Button from "@/app/components/ui/Button/button";
import { Check, Download, Pencil, Plus, Trash2, X } from "lucide-react";

import { useState, useMemo, useEffect } from "react";
import api from '@/services/api';
import ColumnFilters from "../ColumnFilters";
import Pagination from "../Pagination/Pagination";
import AppSelect from '../AppSelect/AppSelect';
import SearchableSelect from "../SearchableSelect/SearchableSelect";


import ConfirmModal from "../ModalWrapper/ConfirmModal";
import SuccessModal from "../ModalWrapper/SuccessModal";
import { useToast } from "../Toast/Toast";
import { Switch } from "@heroui/react";
import DownloadMenu from '../DownloadMenu';

const ModalWrapper = dynamic(() => import('../ModalWrapper/ModalWrapper'), { loading: () => <LoadingSection variant="form" /> });


export default function CrudTable({
  title,
  data = [],
  setData,
  columns,
  formFields,
  apiUrl, // URL de la API para CRUD
  openProveedorModal, // Función para abrir modal de proveedor
  validate, // NEW: Función de validación opcional (formData) => errorString | null
  allowCreate = true,
  defaultValues = {},
  extraActions, // (item) => JSX — acciones adicionales en la columna Acciones
  listFilters = {},
  columnFilters,
  horizontalScroll = false,
  allowExport = false,
  prepareExport,
}) {
  const [exporting, setExporting] = useState(null);
  const [selectedRows, setSelectedRows] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [successOpen, setSuccessOpen] = useState(false);
  const [confirmAddOpen, setConfirmAddOpen] = useState(false);
  const [successAddOpen, setSuccessAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [pagination, setPagination] = useState(null);
  const [pageError, setPageError] = useState('');
  const [pageLoading, setPageLoading] = useState(false);
  const financialRevision = useFinancialRevision();
  const [revision, setRevision] = useState(0);
  const [columnValues, setColumnValues] = useState({});
  const filterFields = columnFilters ?? columns
    .filter((column) => column.filter !== false && column.key !== "_id")
    .map((column) => {
      const field = formFields?.find((item) => item.key === column.key);
      return {
        label: column.label,
        key: `col_${column.key}`,
        type: ["date", "number"].includes(field?.type) ? field.type : undefined,
        options: column.filterOptions ?? (field?.type === "switch" ? [
          { value: "true", label: "Activa" },
          { value: "false", label: "Inactiva" },
        ] : field?.options?.filter((option) => option.value !== "")),
      };
    });
  const filterKey = JSON.stringify({ ...columnValues, ...listFilters });
  useEffect(() => { setSelectedRows({}); }, [filterKey, apiUrl]);
  useEffect(() => {
    if (!allowExport) return;
    setSelectedRows(previous => {
      const updated = { ...previous };
      let changed = false;
      data.forEach(row => {
        const id = row._id || row.id;
        if (updated[id] && updated[id] !== row) {
          updated[id] = row;
          changed = true;
        }
      });
      return changed ? updated : previous;
    });
  }, [data, allowExport]);
  const hasFilters = Object.values(columnValues).some((value) => value.trim());

  function updateColumnFilters(values) {
    setColumnValues(values);
    setCurrentPage(1);
  }
  useEffect(() => {
    if (!apiUrl) return;
    let current = true;
    setPageLoading(true); setPageError('');
    api.getPage(apiUrl.replace('/api/backend', ''), { page: currentPage, pageSize, ...JSON.parse(filterKey) }).then(result => {
      if (!current) return;
      if (result.pagination?.totalPages && currentPage > result.pagination.totalPages) { setCurrentPage(result.pagination.totalPages); return; }
      setData(result.data); setPagination(result.pagination);
    }).catch(error => { if (current) setPageError(error.message); }).finally(() => { if (current) setPageLoading(false); });
    return () => { current = false; };
  }, [apiUrl, currentPage, pageSize, filterKey, revision, financialRevision]);
  const toast = useToast();

  const filteredData = useMemo(() => {
    if (apiUrl) return data;
    const active = Object.entries(columnValues).filter(([, value]) => value.trim());
    return data.filter((item) => active.every(([key, value]) =>
      String(item[key.slice(4)] ?? "").toLowerCase().includes(value.trim().toLowerCase()),
    ));
  }, [data, columnValues, apiUrl]);
  // Calcular paginación
  const totalResults = pagination?.total ?? filteredData.length;
  const totalPages = Math.max(1, pagination?.totalPages ?? Math.ceil(filteredData.length / pageSize));
  const paginatedData = useMemo(() => {
    if (apiUrl) return data;
    const start = (currentPage - 1) * pageSize;
    return filteredData.slice(start, start + pageSize);
  }, [filteredData, currentPage, pageSize, apiUrl, data]);

  const selectedCount = Object.keys(selectedRows).length;
  const allPageSelected = paginatedData.length > 0 && paginatedData.every(row => selectedRows[row._id || row.id]);
  const somePageSelected = paginatedData.some(row => selectedRows[row._id || row.id]);

  function toggleRow(row) {
    const id = row._id || row.id;
    setSelectedRows(previous => {
      const updated = { ...previous };
      if (updated[id]) delete updated[id];
      else updated[id] = row;
      return updated;
    });
  }

  function togglePage() {
    setSelectedRows(previous => {
      const updated = { ...previous };
      paginatedData.forEach(row => {
        const id = row._id || row.id;
        if (allPageSelected) delete updated[id];
        else updated[id] = row;
      });
      return updated;
    });
  }

  async function handleExport(format, row) {
    if (exporting) return;
    const rows = row ? [row] : Object.values(selectedRows);
    if (!rows.length) return;
    setExporting(format);
    try {
      const { createIndividualFiles, downloadFile } = await import('../tableExport.mjs');
      const prepared = prepareExport ? await prepareExport(rows) : { rows, columns: columns.filter(column => column.export !== false) };
      const branding = format === 'pdf'
        ? prepared.branding ?? await api.get('/usuarios/empresa/perfil')
        : undefined;
      const files = await createIndividualFiles(title, prepared.rows, prepared.columns, format, prepared.layout, branding);
      for (const file of files) {
        downloadFile(file.blob, file.filename);
        if (files.length > 1) await new Promise(resolve => setTimeout(resolve, 250));
      }
    } catch (error) {
      toast.error(`No se pudo descargar el archivo: ${error.message}`);
    } finally {
      setExporting(null);
    }
  }

  const estadoOptions = [
    { value: "pendiente", label: "Pendiente", color: "orange" },
    { value: "en_transito", label: "En Tránsito", color: "blue" },
    { value: "finalizado", label: "Finalizado", color: "green" },
    { value: "cancelado", label: "Cancelado", color: "red" },
  ];

  function openModal(item = null) {
    setFieldErrors({});
    setEditingItem(item);
    const initialForm = { ...defaultValues };
    formFields.forEach((f) => {
      if (f.type === "date" && item && item[f.key]) {
        initialForm[f.key] = new Date(item[f.key]).toISOString().split("T")[0];
      } else {
        // Asegurar que si el item existe, se copien todas las props, no solo las de formFields
        // Esto es util para IDs ocultos o campos extras como proveedorId
        initialForm[f.key] =
          item && item[f.key] !== undefined && item[f.key] !== null
            ? item[f.key]
            : defaultValues[f.key] ?? "";
      }
    });
    // Si editamos, preservamos todo el objeto original en el form para no perder datos extras
    if (item) {
      Object.keys(item).forEach((k) => {
        if (initialForm[k] === undefined) initialForm[k] = item[k];
      });
    }
    setForm(initialForm);
    setModalOpen(true);
  }

  function closeModal() {
    // Si estamos confirmando o guardando, no permitir cerrar el modal principal aún
    // Esto evita que se pierda el estado 'editingItem' y 'form' antes de 'handleSave'
    if (confirmAddOpen || saving) return;

    setModalOpen(false);
    setEditingItem(null);
    const resetForm = {};
    formFields.forEach((f) => (resetForm[f.key] = ""));
    setForm(resetForm);
  }

  const requiredFilled = formFields.every(
    (f) => !f.required || (form[f.key] && form[f.key].toString().trim() !== ""),
  );

  const handleSave = async () => {
    // 1. Validar si existe la prop validate
    if (validate) {
      const errorMsg = validate(form);
      if (errorMsg) {
        toast.error(errorMsg);
        return;
      }
    }

    setSaving(true);
    setFieldErrors({});
    const responseError = async (response, fallback) => {
      const payload = await response.json().catch(() => ({}));
      if (payload.code === 'SERVICE_SUSPENDED') window.dispatchEvent(new Event('service-suspended'));
      const errors = Array.isArray(payload.errors) ? payload.errors : [];
      setFieldErrors(Object.fromEntries(errors.map(error => [error.field.split('.')[0], error.message])));
      return new Error(errors.length ? errors.map(error => `${formFields.find(field => field.key === error.field)?.label || error.field}: ${error.message}`).join('; ') : payload.message || fallback);
    };
    try {
      let savedItem;
      if (editingItem) {
        // Editar - PATCH al API
        const idToUpdate = editingItem._id || editingItem.id;
        const response = await fetch(`${apiUrl}/${idToUpdate}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        });
        if (!response.ok) throw await responseError(response, "Error al actualizar");
        const json = await response.json();
        savedItem = json.data;
        // Actualizar en el estado local
        setData(
          data.map((item) => {
            // Check _id match if both exist
            if (item._id && editingItem._id && item._id === editingItem._id) {
              return savedItem;
            }
            // Check id match if both exist
            if (item.id && editingItem.id && item.id === editingItem.id) {
              return savedItem;
            }
            return item;
          }),
        );
        toast.success("Registro actualizado correctamente");
      } else {
        // Agregar - POST al API
        const response = await fetch(apiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        });
        if (!response.ok) throw await responseError(response, "Error al crear");
        const json = await response.json();
        savedItem = json.data;
        // Agregar al estado local
        setData([...(data || []), savedItem]);
        toast.success("Registro agregado correctamente");
      }
      setConfirmAddOpen(false);
      setModalOpen(false);
      setSuccessAddOpen(false);
      setEditingItem(null);
      setRevision(value => value + 1);
    } catch (error) {
      console.error("Error guardando:", error);
      toast.error("Error al guardar: " + error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (itemToDelete) {
      setSaving(true);
      try {
        const response = await fetch(
          `${apiUrl}/${itemToDelete._id || itemToDelete.id}`,
          {
            method: "DELETE",
          },
        );
        if (!response.ok && response.status !== 204)
          throw new Error("Error al eliminar");
        // Eliminar del estado local
        const newData = data.filter(
          (item) =>
            (item._id || item.id) !== (itemToDelete._id || itemToDelete.id),
        );
        setData(newData);
        setSelectedRows(previous => {
          const updated = { ...previous };
          delete updated[itemToDelete._id || itemToDelete.id];
          return updated;
        });
        setConfirmOpen(false);
        setSuccessOpen(false);
        setItemToDelete(null);
        setRevision(value => value + 1);
        toast.success("Registro eliminado correctamente");
      } catch (error) {
        console.error("Error eliminando:", error);
        toast.error("Error al eliminar: " + error.message);
      } finally {
        setSaving(false);
      }
    }
  };

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6">
        <h1 className="text-xl font-bold text-brand-navy dark:text-foreground">
          {title}
        </h1>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {allowExport && ['csv', 'pdf'].map(format => (
            <Button native type="button" key={format}
              onClick={() => handleExport(format)}
              disabled={!selectedCount || !!exporting || pageLoading || !!pageError}
              aria-busy={exporting === format}
              title="Descargar un archivo individual por cada registro seleccionado"
              className="flex items-center gap-1 px-3 py-2 border border-divider rounded-md text-foreground hover:bg-content2 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Download size={16} aria-hidden="true" />
              {exporting === format ? 'Descargando…' : `Descargar ${format.toUpperCase()} (${selectedCount})`}
            </Button>
          ))}
          {allowCreate && <Button native
            onClick={() => openModal()}
            className="flex items-center gap-1 px-3 py-2 bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/80 hover:shadow-md transition-all whitespace-nowrap"
          >
            <Plus size={16} /> Agregar
          </Button>}
        </div>
      </div>

      {allowExport && <div className="mb-3 flex flex-wrap items-center gap-3 text-sm text-default-500">
        <span aria-live="polite">{selectedCount} seleccionados · Un archivo por registro</span>
        {!!selectedCount && <Button native type="button" disabled={!!exporting} onClick={() => setSelectedRows({})} className="inline-flex min-h-10 items-center justify-center rounded-lg px-4 py-2 font-medium text-primary hover:bg-primary/10">Limpiar selección</Button>}
      </div>}

      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        <AppSelect ariaLabel="Mostrar resultados" value={String(pageSize)} onChange={value => { setPageSize(Number(value)); setCurrentPage(1); }} options={[5, 15, 25].map(value => ({ value: String(value), label: `Mostrar ${value}` }))} compact className="w-36" />
        <ColumnFilters fields={filterFields} values={columnValues} onChange={updateColumnFilters} />
      </div>
      {/* Tabla */}
      <div className={horizontalScroll ? "table-frame trip-table-frame" : "table-frame"}>
        <table className="w-full border-collapse">
        <thead className="bg-brand-navy border-b border-brand-navy">
          <tr>
            {allowExport && <th className="w-12 min-w-12 px-3 py-3 text-center align-middle">
              <input type="checkbox" aria-label="Seleccionar todos los registros de esta página"
                checked={allPageSelected}
                ref={element => { if (element) element.indeterminate = somePageSelected && !allPageSelected; }}
                disabled={!!exporting || pageLoading || !paginatedData.length}
                onChange={togglePage} className="mx-auto block size-4 accent-primary" />
            </th>}
            {columns.map((col) => (
              <th
                key={col.key}
                className="px-6 py-3 text-left text-sm font-semibold text-white uppercase tracking-wide"
              >
                {col.label}
              </th>
            ))}
            <th className="px-6 py-3 text-center text-sm font-semibold text-white uppercase tracking-wide">
              Acciones
            </th>
          </tr>
        </thead>
        <tbody>
          {pageLoading ? <TableSkeletonRows columns={columns.length + 1 + (allowExport ? 1 : 0)} rows={pageSize} /> : paginatedData.length === 0 ? (
            <tr>
              <CopyableTableCell
                colSpan={columns.length + 1 + (allowExport ? 1 : 0)}
                className="px-6 py-8 text-center text-foreground/60"
              >
                {hasFilters
                  ? "No se encontraron resultados"
                  : "No hay registros"}
              </CopyableTableCell>
            </tr>
          ) : (
            paginatedData.map((item) => (
              <tr
               
                key={item._id || item.id}
                className="bg-content1 hover:bg-content2 transition-colors border-b border-divider"
              >
                {allowExport && <CopyableTableCell className="w-12 min-w-12 px-3 py-4 text-center align-middle">
                  <input type="checkbox" aria-label={`Seleccionar ${item.nombre || item.patente || 'registro'}`}
                    checked={!!selectedRows[item._id || item.id]} disabled={!!exporting || pageLoading}
                    onChange={() => toggleRow(item)} className="mx-auto block size-4 accent-primary" />
                </CopyableTableCell>}
                {columns.map((col) => {
                  // Columnas normales o personalizadas
                  if (col.render) {
                    const setRowData = async (updatedRow) => {
                      try {
                        const idToUpdate = updatedRow._id || updatedRow.id;
                        const response = await fetch(`${apiUrl}/${idToUpdate}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify(updatedRow),
                        });
                        if (!response.ok) throw new Error("Error al actualizar");
                        const json = await response.json();
                        const savedItem = json.data;
                        setData(
                          data.map((r) => {
                            if (r._id && savedItem._id && r._id === savedItem._id) return savedItem;
                            if (r.id && savedItem.id && r.id === savedItem.id) return savedItem;
                            return r;
                          })
                        );
                        toast.success("Registro actualizado correctamente");
                      } catch (error) {
                        console.error("Error al actualizar:", error);
                        toast.error("Error al actualizar: " + error.message);
                      }
                    };

                    return (
                      <CopyableTableCell
                        key={`${item._id || item.id}-${col.key}`}
                        className="px-6 py-4"
                      >
                        {col.render(item[col.key], item, setRowData)}
                      </CopyableTableCell>
                    );
                  }

                  return (
                    <CopyableTableCell
                      key={`${item._id || item.id}-${col.key}`}
                      className="px-6 py-4 text-foreground"
                    >
                      {item[col.key] || "-"}
                    </CopyableTableCell>
                  );
                })}

                {/* Acciones */}
                <CopyableTableCell className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center justify-center gap-3">
                    {extraActions && extraActions(item)}
                    {allowExport && <DownloadMenu label={item.nombre || item.patente || 'registro'}
                      disabled={!!exporting || pageLoading} onSelect={format => handleExport(format, item)} />}
                    <Button aria-label="Editar" native
                      onClick={() => openModal(item)}
                      className="text-yellow-500 hover:text-yellow-600"
                    >
                      <Pencil size={20} />
                    </Button>
                    <Button aria-label="Eliminar" native
                      onClick={() => {
                        setItemToDelete(item);
                        setConfirmOpen(true);
                      }}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 size={20} />
                    </Button>
                  </div>
                </CopyableTableCell>
              </tr>
            ))
          )}
        </tbody>
        </table>
      </div>

      {pageError && <p role="alert" className="text-danger mt-3">{pageError} <Button native onClick={() => setRevision(value => value + 1)} className="underline">Reintentar</Button></p>}

      <Pagination
        page={currentPage}
        total={totalResults}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        loading={pageLoading}
        summary={`Mostrando ${totalResults ? (currentPage - 1) * pageSize + 1 : 0}-${Math.min(currentPage * pageSize, totalResults)} de ${totalResults}`}
      />

      {/* Modal agregar/editar */}
      {modalOpen && <ModalWrapper
        isOpen={modalOpen}
        onClose={closeModal}
        title={editingItem ? `Editar ${title}` : `Agregar ${title}`}
      >
        <div className="max-h-[70vh] overflow-y-auto p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmAddOpen(true);
            }}
            className="space-y-4"
          >
            {formFields.map((f) => (
              <div key={f.key}>
                {f.render ? (
                  f.render({ form, setForm, field: f, editingItem })
                ) : (
                  <>
                    {f.type !== "switch" && (
                      <label className="block mb-1 font-medium">
                        {f.label} {f.required ? "*" : ""}
                      </label>
                    )}
                    {f.type === "select" ? (
                      <SearchableSelect
                        value={form[f.key] || ""}
                        onChange={(val) => setForm({ ...form, [f.key]: val })}
                        options={f.options || []}
                        placeholder="Seleccionar..."
                        className="w-full"
                        disabled={false}
                        variant="inline"
                      />
                    ) : f.type === "switch" ? (
                      <div
                        className="flex items-center justify-between p-4 rounded-xl border border-divider bg-content2/30 hover:bg-content2 transition-colors cursor-pointer"
                        onClick={() =>
                          setForm({ ...form, [f.key]: !form[f.key] })
                        }
                      >
                        <div className="flex flex-col gap-1">
                          <span className="text-foreground font-medium">
                            {f.label}
                          </span>
                          <span
                            className={`text-tiny ${form[f.key] ? "text-success" : "text-default-500"}`}
                          >
                            {form[f.key]
                              ? "Usuario Activo"
                              : "Usuario Inactivo"}
                          </span>
                        </div>
                        <div onClick={(e) => e.stopPropagation()}>
                          <Switch
                            isSelected={!!form[f.key]}
                            onChange={(val) =>
                              setForm({ ...form, [f.key]: val })
                            }                            aria-label={f.label || "Usuario activo"}
                            className="group"
                          >
                            <Switch.Content>
                              <Switch.Control className="bg-red-500 group-data-[selected]:bg-green-500">
                                <Switch.Thumb>
                                  <Switch.Icon>
                                    {form[f.key] ? <Check size={12} /> : <X size={12} />}
                                  </Switch.Icon>
                                </Switch.Thumb>
                              </Switch.Control>
                            </Switch.Content>
                          </Switch>
                        </div>
                      </div>
                    ) : (
                      <input
                        type={f.type || "text"}
                        value={form[f.key] || ""}
                        min={
                          f.type === "date" && f.minDateFrom
                            ? form[f.minDateFrom]
                            : undefined
                        }
                        onChange={(e) =>
                          setForm({ ...form, [f.key]: e.target.value })
                        }
                        className="w-full p-2 border border-divider rounded-md focus:outline-none focus:ring-2 focus:ring-secondary bg-transparent text-foreground"
                        required={f.required}
                      />
                    )}
                  </>
                )}
                {fieldErrors[f.key] && <p role="alert" className="mt-1 text-sm text-danger">{fieldErrors[f.key]}</p>}
              </div>
            ))}
            <div className="flex justify-end gap-3">
              <Button native
                type="button"
                onClick={closeModal}
                className="px-4 py-2 bg-default-400 text-white rounded hover:bg-default-500 transition"
              >
                Cancelar
              </Button>
              <Button native
                type="submit"
                disabled={!requiredFilled}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition disabled:opacity-50"
              >
                Guardar
              </Button>
            </div>
          </form>
        </div>
      </ModalWrapper>}

      {/* Confirmaciones y éxito */}
      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleDelete}
        title="Confirmar eliminación"
        message={`¿Seguro que querés eliminar "${itemToDelete?.nombre || itemToDelete?.razon_social || itemToDelete?.origen || "este registro"}"?`}
        label="Eliminar"
        bgcolor="bg-red-600"
        bghover="red"
      />
      <SuccessModal
        isOpen={successOpen}
        onClose={() => setSuccessOpen(false)}
        message="Registro eliminado con éxito"
      />
      <ConfirmModal
        isOpen={confirmAddOpen}
        onClose={() => setConfirmAddOpen(false)}
        onConfirm={handleSave}
        title={editingItem ? "Confirmar edición" : "Confirmar registro"}
        message={
          editingItem
            ? "¿Seguro que querés guardar los cambios?"
            : "¿Seguro que querés agregar este registro?"
        }
        label={editingItem ? "Guardar" : "Agregar"}
        bgcolor="bg-green-600"
        bghover="green"
      />
      <SuccessModal
        isOpen={successAddOpen}
        onClose={() => setSuccessAddOpen(false)}
        message="Registro agregado con éxito"
      />
    </div>
  );
}
