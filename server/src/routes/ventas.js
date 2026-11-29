const express=require('express');
const db=require('../db');
const {filters,asyncHandler,intOrNull}=require('../middleware/util');
const router=express.Router();
const columns='id_venta,numero_documento,linea,to_char(fecha,\'YYYY-MM-DD\') AS fecha,sku,producto,categoria,cliente,vendedor,region,cantidad,precio_unitario,descuento,importe_total,origen_dato';
function csvCell(v){const s=String(v??'');const safe=/^[=+@\t\r]/.test(s)||/^-[^0-9]/.test(s)?"'"+s:s;return '"'+safe.replace(/"/g,'""')+'"';}
router.get('/',asyncHandler(async(req,res)=>{
  const {where,params}=filters(req.query);
  const page=Math.min(Math.max(Number.parseInt(req.query.page,10)||1,1),10000);
  const limit=Math.min(Math.max(Number.parseInt(req.query.limit,10)||20,1),100);
  const [total,rows]=await Promise.all([
    db.query(`SELECT count(*)::int AS total FROM bi.v_ventas_detalle v ${where}`,params),
    db.query(`SELECT ${columns} FROM bi.v_ventas_detalle v ${where} ORDER BY v.fecha DESC,v.id_venta DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`,[...params,limit,(page-1)*limit])
  ]);
  res.json({total:total.rows[0].total,page,limit,items:rows.rows});
}));
router.get('/export',asyncHandler(async(req,res)=>{
  const {where,params}=filters(req.query);
  const r=await db.query(`SELECT ${columns} FROM bi.v_ventas_detalle v ${where} ORDER BY v.fecha DESC,v.id_venta DESC LIMIT 10000`,params);
  res.set('Content-Type','text/csv; charset=utf-8');res.set('Content-Disposition','attachment; filename="nova_ventas.csv"');
  const keys=['id_venta','numero_documento','linea','fecha','sku','producto','categoria','cliente','vendedor','region','cantidad','precio_unitario','descuento','importe_total','origen_dato'];
  res.write('\ufeff'+keys.join(',')+'\r\n');for(const row of r.rows)res.write(keys.map(key=>csvCell(row[key])).join(',')+'\r\n');res.end();
}));
router.get('/:id',asyncHandler(async(req,res)=>{
  const id=intOrNull(req.params.id);if(!id)return res.status(400).json({error:'ID inválido'});
  const r=await db.query(`SELECT ${columns} FROM bi.v_ventas_detalle v WHERE v.id_venta=$1`,[id]);
  if(!r.rowCount)return res.status(404).json({error:'Venta no encontrada'});res.json(r.rows[0]);
}));
module.exports=router;
