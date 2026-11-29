'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {armarInteligencia,PISO_WAPE}=require('../src/services/inteligencia');
const rows=[
 {sku:'A',producto:'Arroz',categoria:'Abarrotes',ingresos:'800',unidades:'20',acumulado:'800'},
 {sku:'B',producto:'Leche',categoria:'Lacteos',ingresos:'150',unidades:'5',acumulado:'950'},
 {sku:'C',producto:'Cafe',categoria:'Bebidas',ingresos:'50',unidades:'2',acumulado:'1000'}
];
const alert={sku:'A',producto:'Arroz',categoria:'Abarrotes',semana:'2026-10-19',unidades:12,base:32,tipo:'CAIDA',intensidad:2};
const base={ventas:rows,anomalias:{alertas:[alert],resumen:{alertas:1,evaluacion_suficiente:true},metodologia:'MAD',advertencia:'Revisar'},
 metricas:[{sku:'A',modelo:'RANDOM_FOREST',datos_suficientes:true,n_prueba:8,wape:'18.24',es_linea_base:false},
  {sku:'A',modelo:'PROMEDIO_4',datos_suficientes:true,n_prueba:8,wape:'38.03',es_linea_base:true}],
 corrida:{id_corrida:5,fecha_corte:'2026-10-25'},origen:'SIMULADO',desde:'2026-01-01',hasta:'2026-10-31'};
test('prioriza caída sustentada en producto A sin afirmar causa',()=>{
 const d=armarInteligencia(base),x=d.acciones.find(v=>v.sku==='A');
 assert.equal(d.resumen.grupo_a,1);assert.equal(x.prioridad,'ALTA');
 assert.equal(x.pronostico.wape,18.24);assert.equal(x.pronostico.util_para_revision,true);
 assert.match(x.accion,/Investigar/i);assert.match(x.motivo,/No se conoce su causa/i);
});
test('nunca traslada pronósticos simulados a datos importados',()=>{
 const d=armarInteligencia({...base,origen:'IMPORTADO'});
 assert.equal(d.resumen.alertas_prioritarias,0);
 assert.ok(d.acciones.every(x=>x.prioridad==='EXPLORATORIA'));
});
test('sin información no inventa productos rentables ni señales',()=>{
 const d=armarInteligencia({...base,ventas:rows.map(r=>({...r,ingresos:'0',acumulado:'0'})),anomalias:{alertas:[],resumen:{alertas:0,evaluacion_suficiente:false}}});
 assert.equal(d.resumen.ventas_netas,0);
 assert.ok(d.acciones.every(x=>x.prioridad==='SIN DATOS'));
});
test('no acepta métricas con muestras insuficientes',()=>{
 const d=armarInteligencia({...base,metricas:[{sku:'A',modelo:'RANDOM_FOREST',n_prueba:2,wape:'1.2',datos_suficientes:true}]});
 assert.equal(d.acciones.find(x=>x.sku==='A').pronostico,null);
 assert.equal(PISO_WAPE,25);
});
test('exhibe advertencias cuando no existe corrida compatible',()=>{
 const d=armarInteligencia({...base,corrida:null,metricas:[],anomalias:{alertas:[],resumen:{alertas:0,evaluacion_suficiente:true}}});
 assert.ok(d.advertencias.some(x=>x.includes('No hay corrida')));
});
