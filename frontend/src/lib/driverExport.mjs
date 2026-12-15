function displayDate(value) {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

export function driverExport(company, drivers, trucks = []) {
  if (!company?.nombre) throw new Error('No se pudieron obtener los datos de tu empresa.');
  const truckId = driver => String(driver.camionId?._id || driver.camionId?.id || driver.camionId || '');
  const truckFields = [
    ['patente', 'Patente'], ['marca', 'Marca'], ['modelo', 'Modelo'], ['anio', 'Año'],
    ['seguro', 'Seguro'], ['numero_poliza', 'Número de póliza'], ['vencimiento_seguro', 'Vencimiento del seguro'],
    ['numero_chasis', 'Nº de chasis'], ['numero_motor', 'Nº de motor'],
  ];
  return {
    layout: 'lines',
    branding: { logo: company.logo, nombre: company.nombre },
    columns: [
      { key: 'empresa', label: 'Empresa' },
      { key: 'cuit', label: 'CUIT' },
      { key: 'domicilio', label: 'Domicilio' },
      { key: 'nombre', label: 'Chofer' },
      { key: 'dni', label: 'DNI' },
      { key: 'permiso_internacional', label: 'Permiso internacional' },
      { key: 'vencimiento_permiso', label: 'Vto.' },
      { key: 'numero_paut', label: 'Nº PAUT' },
      ...(drivers.some(driver => truckId(driver)) ? truckFields.map(([key, label]) => ({ key: `camion_${key}`, label, section: 'Camión', visibleWhen: row => row.tieneCamion })) : []),
    ],
    rows: drivers.map(driver => {
      const id = truckId(driver);
      const truck = trucks.find(item => String(item._id || item.id) === id);
      const vehicle = id ? Object.fromEntries(truckFields.map(([key]) => [`camion_${key}`, key === 'vencimiento_seguro' ? displayDate(truck?.[key]) : truck?.[key]])) : {};
      if (id && !truck) vehicle.camion_patente = 'Datos del camión no disponibles';
      return {
      _id: driver._id || driver.id,
      nombre: driver.nombre,
      dni: driver.dni,
      empresa: company.nombre,
      cuit: company.cuit,
      domicilio: company.domicilio,
      permiso_internacional: company.permiso_internacional,
      vencimiento_permiso: displayDate(company.vencimiento_permiso),
      numero_paut: company.numero_paut,
      tieneCamion: !!id,
      ...vehicle,
    }; }),
  };
}
