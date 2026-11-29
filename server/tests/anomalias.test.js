'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {median,mondayOnOrAfter,sundayOnOrBefore,evaluarPunto,evaluarAnomalias}=require('../src/services/anomalias');
test('mediana y normalizacion de semanas ISO',()=>{
 assert.equal(median([1,10,4]),4);
 assert.equal(median([1,3,7,9]),5);
 assert.equal(mondayOnOrAfter('2026-01-01'),Date.parse('2026-01-05T00:00:00Z'));
 assert.equal(sundayOnOrBefore('2026-10-31'),Date.parse('2026-10-25T00:00:00Z'));
 assert.equal(sundayOnOrBefore('2026-11-29'),Date.parse('2026-11-29T00:00:00Z'));
 assert.equal(sundayOnOrBefore('2026-11-23'),Date.parse('2026-11-22T00:00:00Z'));
});
test('detector marca pico y caída, ignora fluctuaciones normales',()=>{
 const baseline=[80,85,82,82,79,85,81,84];
 assert.equal(evaluarPunto(155,baseline).tipo,'PICO');
 assert.equal(evaluarPunto(20,baseline).tipo,'CAIDA');
 assert.equal(evaluarPunto(83,baseline).tipo,'NORMAL');
 assert.equal(evaluarPunto(90,[0,0,0]),null);
});
test('sólo semanas completas; periodos importados escasos dan aviso',()=>{
 const p=[{sku:'NOV-1',nombre:'A',categoria:'X',estado:'ACTIVO'}];
 const filas=[];for(let i=0;i<15;i++){
  const date=new Date(Date.parse('2026-01-05T00:00:00Z')+i*7*86400000).toISOString().slice(0,10);
  filas.push({sku:'NOV-1',semana:date,unidades:i===13?'350':'100'});
 }
 const base={productos:p,filas,desde:'2026-01-01',hasta:'2026-04-30',primeraFecha:'2026-01-05',ultimaFecha:'2026-04-30',sku:'NOV-1'};
 const d=evaluarAnomalias({...base,origen:'SIMULADO'});
 assert.equal(d.periodo.primera_semana,'2026-01-05');
 assert.equal(d.periodo.ultima_semana,'2026-04-20');
 assert.ok(d.alertas.some(x=>x.tipo==='PICO'&&x.semana==='2026-04-06'));
 assert.ok(!d.alertas.some(x=>x.semana<'2026-03-02'));
 const sparse=evaluarAnomalias({...base,filas:filas.slice(0,3),origen:'IMPORTADO'});
 assert.equal(sparse.resumen.alertas,0);
 assert.equal(sparse.resumen.evaluacion_suficiente,false);
});
test('rechaza evidencia con historial fuera de fecha de fuente',()=>{
 const d=evaluarAnomalias({productos:[{sku:'A',nombre:'A',estado:'ACTIVO'}],
 filas:[{sku:'A',semana:'2026-03-02',unidades:100}],desde:'2026-03-01',hasta:'2026-03-15',
 primeraFecha:'2026-03-02',ultimaFecha:'2026-03-15',origen:'SIMULADO',sku:'A'});
 assert.equal(d.resumen.alertas,0);
 assert.equal(d.serie[0].base,undefined);
});
