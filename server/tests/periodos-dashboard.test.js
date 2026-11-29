'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const {parseOrigen,monthEnd,classifyMonth,annotateMonthly,buildCoverageSummary,previousPeriod}=require('../src/services/periodos-dashboard');
const coverage={simDesde:'2024-01-01',simHasta:'2026-10-31'};
test('origen permitido y por defecto',()=>{assert.equal(parseOrigen(), 'SIMULADO');assert.equal(parseOrigen('TODOS'),'TODOS');assert.equal(parseOrigen('importado'),'IMPORTADO');assert.throws(()=>parseOrigen('SIMULADO; DROP TABLE usuarios'),/Origen/);});
test('octubre simulado es completo; noviembre importado no lo es',()=>{
 assert.equal(classifyMonth('2026-10',{...coverage,origen:'SIMULADO'}).estado,'COMPLETO');
 assert.equal(classifyMonth('2026-11',{...coverage,origen:'TODOS'}).estado,'PARCIAL');
 assert.equal(classifyMonth('2026-11',{...coverage,origen:'IMPORTADO'}).estado,'NO_VERIFICADA');
});
test('filtro corta mes y marca parcial, incluso para fuente simulada',()=>{
 assert.equal(classifyMonth('2026-10',{...coverage,origen:'SIMULADO',to:'2026-10-15'}).estado,'PARCIAL');
 assert.equal(classifyMonth('2026-01',{...coverage,origen:'SIMULADO',from:'2026-01-02'}).estado,'PARCIAL');
});
test('febrero y fin de mes manejan año bisiesto',()=>{assert.equal(monthEnd('2024-02'),'2024-02-29');assert.equal(monthEnd('2025-02'),'2025-02-28');assert.throws(()=>monthEnd('2026-13'));});
test('registros de meses no se convierten en ceros inventados',()=>{
 const rows=annotateMonthly([{etiqueta:'2026-10',ventas:100},{etiqueta:'2026-11',ventas:2}],{...coverage,origen:'TODOS'});
 assert.equal(rows[0].estado,'COMPLETO');assert.equal(rows[1].estado,'PARCIAL');assert.equal(rows[1].ventas,2);
 const summary=buildCoverageSummary(rows,{origen:'TODOS'});assert.equal(summary.meses_advertidos,1);assert.match(summary.aviso,/cobertura parcial/);
});
test('importación escasa se trata como cobertura desconocida y no caída real',()=>{
 const rows=annotateMonthly([{etiqueta:'2026-11',ventas:20}],{...coverage,origen:'IMPORTADO'});
 assert.equal(rows[0].estado,'NO_VERIFICADA');assert.match(buildCoverageSummary(rows,{origen:'IMPORTADO'}).aviso,/no garantizan cobertura/);
});
test('intervalo de comparación anterior es cronológico y de igual duración',()=>{
 assert.deepEqual(previousPeriod('2026-10-01','2026-10-31'),{from:'2026-08-31',to:'2026-09-30'});
 assert.equal(previousPeriod(null,'2026-10-31'),null);
});
