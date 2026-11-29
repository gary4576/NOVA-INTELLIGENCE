const test=require('node:test');
const assert=require('node:assert/strict');
const {claseABC,fechaValida,validarFiltros,resumirPareto}=require('../src/services/pareto');

test('clasifica ABC según acumulado anterior al producto',()=>{
  assert.equal(claseABC(2,100,79),'A');
  assert.equal(claseABC(3,100,80),'B');
  assert.equal(claseABC(1,100,95),'C');
  assert.equal(claseABC(0,100,0),'C');
  assert.equal(claseABC(100,0,0),'C');
});
test('valida fechas y bloquea un origen inventado',()=>{
  assert.equal(fechaValida('2026-02-29'),false);
  assert.equal(fechaValida('2024-02-29'),true);
  assert.throws(()=>validarFiltros({desde:'2026-11-01',hasta:'2026-10-01'}),/fechas/);
  assert.throws(()=>validarFiltros({origen:"SIMULADO'; DROP TABLE"}),/Origen/);
  assert.deepEqual([validarFiltros({}).desdeId,validarFiltros({}).hastaId],[20260101,20261031]);
});
test('incluye productos sin ventas en clase C y cruza umbral en A',()=>{
 const a=resumirPareto([
  {sku:'A',producto:'A',categoria:'X',ingresos:'79.00',unidades:'1',acumulado:'79.00'},
  {sku:'B',producto:'B',categoria:'X',ingresos:'2.00',unidades:'1',acumulado:'81.00'},
  {sku:'C',producto:'C',categoria:'X',ingresos:'19.00',unidades:'1',acumulado:'100.00'},
  {sku:'D',producto:'D',categoria:'X',ingresos:'0.00',unidades:'0',acumulado:'100.00'}
 ]);
 assert.deepEqual(a.productos.map(x=>x.clase),['A','A','B','C']);
 assert.equal(a.resumen.porcentaje_a,81);
 assert.equal(a.resumen.productos_catalogo,4);
 assert.equal(a.resumen.productos_con_ventas,3);
});
