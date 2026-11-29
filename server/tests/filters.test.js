const test=require('node:test');const assert=require('node:assert/strict');
const {filters,dateOrNull,intOrNull}=require('../src/middleware/util');
test('filtros correctamente parametrizados',()=>{
 const f=filters({from:'2026-01-01',to:'2026-02-01',id_categoria:'2'});
 assert.match(f.where,/v.fecha >= \$1/);assert.match(f.where,/v.id_categoria = \$3/);
 assert.deepEqual(f.params,['2026-01-01','2026-02-01',2]);
});
test('no inyecta cadenas SQL como condición',()=>{
 assert.throws(()=>filters({id_categoria:'1; DROP TABLE dw.fact_ventas'}),/identificador/);
});
test('rechaza rango invertido',()=>{
 assert.throws(()=>filters({from:'2026-04-01',to:'2026-03-01'}),/fecha inicial/);
});
test('fechas correctas e identificadores',()=>{
 assert.equal(dateOrNull('2026-02-01'),'2026-02-01');assert.equal(intOrNull('42'),42);
});
