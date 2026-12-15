import { driverExport } from '../src/lib/driverExport.mjs';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCsv, exportValues, createRecordPdf, createIndividualFiles } from '../src/app/components/ui/tableExport.mjs';

test('CSV preserves accents, separators, quotes, line breaks, zero and missing data, and escapes formulas', () => {
  const columns = ['nombre', 'telefono', 'nota', 'cantidad', 'faltante'].map(key => ({ key, label: key }));
  const csv = createCsv([{ nombre: 'José; "Pérez"', telefono: '+541234', nota: 'Una\nnota', cantidad: 0 }], columns);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"José; ""Pérez"""'));
  assert.ok(csv.includes('"\'+541234"'));
  assert.ok(csv.includes('"Una\nnota";"0";""'));
  assert.ok(createCsv([{ nombre: '=1+1' }], columns).includes('"\'=1+1"'));
});

test('exports readable derived values instead of internal IDs or rendered components', () => {
  assert.deepEqual(exportValues([{ camionId: 'internal-id' }], [{ key: 'camionId', exportValue: () => 'AB123CD' }]), [['AB123CD']]);
});

test('each selected record produces a separate CSV with no data from other records', async () => {
  const rows = [{ _id: 'a1', nombre: 'José Pérez', dni: '123' }, { _id: 'a2', nombre: 'Ana López', dni: '456' }];
  const columns = [{ key: 'nombre', label: 'Nombre' }, { key: 'dni', label: 'DNI' }];
  const files = await createIndividualFiles('Choferes', rows, columns, 'csv');
  assert.equal(files.length, 2);
  assert.equal(files[0].filename, 'chofer-Jose-Perez.csv');
  assert.equal(files[1].filename, 'chofer-Ana-Lopez.csv');
  const first = await files[0].blob.text();
  assert.ok(first.includes('José Pérez'));
  assert.ok(!first.includes('Ana López'));
  assert.equal(first.split('\r\n').length, 2);
});

test('each selected vehicle produces a separate PDF named by its plate', async () => {
  const rows = [{ _id: 'a1', patente: 'AA/123:BB' }, { _id: 'a2', patente: 'AA/456:CC' }];
  const files = await createIndividualFiles('Camiones', rows, [{ key: 'patente', label: 'Patente' }], 'pdf');
  assert.equal(files.length, 2);
  assert.notEqual(files[0].filename, files[1].filename);
  assert.equal(files[0].filename, 'camion-AA-123-BB.pdf');
  for (const file of files) {
    assert.ok(!/[\\/:*?"<>|]/.test(file.filename));
    assert.ok((await file.blob.text()).startsWith('%PDF-'));
  }
  assert.deepEqual(await createIndividualFiles('Camiones', [], [], 'pdf'), []);
  const [semi] = await createIndividualFiles('Semirremolques', [{ patente: 'AB123CD' }], [], 'csv');
  assert.equal(semi.filename, 'semirremolque-AB123CD.csv');
});

test('individual PDF wraps long values across pages and repeats identity and page headers', async () => {
  const pdf = await createRecordPdf('Choferes', { nombre: 'José Pérez', nota: 'Detalle '.repeat(2500) }, [
    { key: 'nombre', label: 'Nombre' }, { key: 'nota', label: 'Observación' },
  ]);
  assert.ok(pdf.getNumberOfPages() > 2);
  const output = pdf.output();
  assert.ok(output.startsWith('%PDF-'));
  assert.ok(!output.includes('Atlas Ops - Choferes'));
  assert.ok(!output.includes('Ficha individual'));
  assert.ok(!output.includes(new Date().toLocaleString('es-AR')));
  const brandFont = pdf.internal.getFont('Poppins', 'bold').id;
  for (let page = 1; page <= pdf.getNumberOfPages(); page++) assert.ok(pdf.internal.pages[page].join('\n').includes(`/${brandFont} 11 Tf`));
  assert.ok(output.includes('Detalle'));
});

test('PDF headers place the Atlas icon on the right and retain the company logo on the left', async () => {
  const logo = 'data:image/png;base64,' + readFileSync(new URL('../public/atlas-choferes-192.png', import.meta.url)).toString('base64');
  for (const layout of [undefined, 'lines']) {
    const pdf = await createRecordPdf('Camiones', { patente: 'AB123CD' }, [{ key: 'patente', label: 'Patente' }], layout, { logo });
    const commands = pdf.internal.pages[1];
    const imagePositions = commands.flatMap((command, index) => command === '/I0 Do' ? [commands[index - 1].split(' ').map(Number)] : []);
    // Only the uploaded company logo is rasterized; Atlas is a transparent vector.
    assert.equal(imagePositions.length, 1);
    assert.ok(imagePositions[0][4] < 100);
    assert.ok(pdf.output().includes('/URI (https://atlasops.com.ar/)'));
    const output = pdf.output();
    assert.ok(!output.includes('Atlas Ops - Camiones'));
    assert.ok(!output.includes('Ficha individual'));
    assert.ok(output.includes('AB123CD'));
  }
});

test('driver documents use the logged-in company and follow the example order', async () => {
  const company = { nombre: 'ZANON IVAN JESUS', cuit: '23-30972392-9', domicilio: 'LOS ABEDULES 4612-CHACRAS DE CORIA', numero_paut: '17464', permiso_internacional: '17695C17395', vencimiento_permiso: '2023-08-31' };
  const drivers = [{ _id: 'd1', nombre: 'JOSE MOYANO', dni: '32635054', empresa: 'Untrusted company', cuit: 'incorrect' }, { _id: 'd2', nombre: 'OTRO CHOFER', dni: '999' }];
  const config = driverExport(company, drivers);
  assert.deepEqual(config.columns.map(column => column.label), ['Empresa','CUIT','Domicilio','Chofer','DNI','Permiso internacional','Vto.','Nº PAUT']);
  assert.equal(config.rows[0].empresa, company.nombre);
  assert.equal(config.rows[0].vencimiento_permiso, '31/08/2023');
  for (const format of ['csv', 'pdf']) {
    const files = await createIndividualFiles('Choferes', config.rows, config.columns, format, config.layout);
    assert.equal(files.length, 2);
    assert.equal(files[0].filename, `chofer-JOSE-MOYANO.${format}`);
    const text = await files[0].blob.text();
    for (const value of ['ZANON IVAN JESUS', '23-30972392-9', 'LOS ABEDULES', 'JOSE MOYANO', '32635054', '17695C17395', '31/08/2023', '17464']) assert.ok(text.includes(value));
    assert.ok(!text.includes('OTRO CHOFER'));
    assert.ok(!text.includes('Untrusted company'));
    if (format === 'csv') {
      assert.equal(text.split('\r\n').length, 8);
      assert.ok(!text.includes('\\uFEFF'));
      assert.ok(!text.includes('\\r\\n'));
      const bytes = new Uint8Array(await files[0].blob.arrayBuffer());
      assert.deepEqual([...bytes.slice(0, 3)], [0xEF, 0xBB, 0xBF]);
    }
  }
  assert.throws(() => driverExport(null, drivers));
});

test('company logo is embedded in both PDF layouts and repeated on continuation pages', async () => {
  const logo = 'data:image/png;base64,' + readFileSync(new URL('../public/atlas-choferes-192.png', import.meta.url)).toString('base64');
  const company = { nombre: 'Empresa de la sesión', logo };
  const config = driverExport(company, [{ nombre: 'Chofer', dni: '123' }]);
  assert.equal(config.branding.logo, logo);
  for (const layout of [undefined, 'lines']) {
    const pdf = await createRecordPdf('Choferes', { nombre: 'Chofer', detalle: 'Detalle '.repeat(3000) }, [{ key: 'detalle', label: 'Detalle' }], layout, config.branding);
    assert.ok(pdf.getNumberOfPages() > 1);
    assert.ok(pdf.output().includes('/Subtype /Image'));
    for (let page = 1; page <= pdf.getNumberOfPages(); page++) {
      assert.ok(pdf.internal.pages[page].join('\n').includes('/I0 Do'));
    }
  }
  const [file] = await createIndividualFiles('Choferes', config.rows, config.columns, 'pdf', config.layout, config.branding);
  assert.ok((await file.blob.text()).includes('/Subtype /Image'));
  const [csv] = await createIndividualFiles('Choferes', config.rows, config.columns, 'csv', config.layout, config.branding);
  assert.ok(!(await csv.blob.text()).includes('data:image'));
});

test('each driver PDF and CSV includes only their assigned truck, including policy and technical data', async () => {
  const company = { nombre: 'Empresa de la sesión' };
  const drivers = [{ _id: 'd1', nombre: 'Juan', dni: '123', camionId: 't1' }, { _id: 'd2', nombre: 'Ana', camionId: 't2' }, { _id: 'd3', nombre: 'Luis' }];
  const trucks = [
    { _id: 't1', patente: 'AA111BB', marca: 'Volvo', modelo: 'FH', anio: 2020, seguro: 'Seguro Uno', numero_poliza: 'POL-111', vencimiento_seguro: '2027-06-15', numero_chasis: 'CHASIS-111', numero_motor: 'MOTOR-111' },
    { _id: 't2', patente: 'CC222DD', numero_poliza: 'POL-222' },
  ];
  const config = driverExport(company, drivers, trucks);
  for (const format of ['pdf', 'csv']) {
    const files = await createIndividualFiles('Choferes', config.rows, config.columns, format, config.layout, config.branding);
    const first = await files[0].blob.text();
    for (const value of ['AA111BB', 'Volvo', 'FH', '2020', 'Seguro Uno', 'POL-111', '15/06/2027', 'CHASIS-111', 'MOTOR-111']) assert.ok(first.includes(value), `${format}: ${value}`);
    assert.ok(!first.includes('CC222DD'));
    assert.ok(!first.includes('POL-222'));
    if (format === 'csv') {
      assert.ok(first.includes('"Camión";""\r\n"Patente";"AA111BB"'));
      assert.ok(!first.includes('Camión · Seguro'));
    }
    assert.ok((await files[1].blob.text()).includes('CC222DD'));
    const unassigned = await files[2].blob.text();
    assert.ok(!unassigned.includes('AA111BB'));
    assert.ok(!unassigned.includes('CC222DD'));
    assert.equal(files[0].filename, `chofer-Juan.${format}`);
  }
});
