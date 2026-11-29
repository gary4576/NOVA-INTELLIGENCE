function asyncHandler(fn){return (req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);}
function dateOrNull(s){if(!s)return null;if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||Number.isNaN(Date.parse(s))||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)throw Object.assign(new Error('Fecha inválida. Usa AAAA-MM-DD.'),{status:400});return s;}
function intOrNull(s){if(s===undefined||s===null||s==='')return null;const n=Number(s);if(!Number.isSafeInteger(n)||n<1)throw Object.assign(new Error('El identificador debe ser un entero positivo.'),{status:400});return n;}
function filters(query,opts={}){
  const params=[];const clauses=[];
  function add(expr,value){params.push(value);clauses.push(expr.replace(/\?/g,()=>`$${params.length}`));}
  const from=dateOrNull(query.from),to=dateOrNull(query.to);
  if(from&&to&&from>to)throw Object.assign(new Error('La fecha inicial supera a la final.'),{status:400});
  if(from)add(`${opts.alias||'v'}.fecha >= ?`,from);
  if(to)add(`${opts.alias||'v'}.fecha <= ?`,to);
  for(const key of ['id_categoria','id_region','id_producto']){
    const n=intOrNull(query[key]);if(n)add(`${opts.alias||'v'}.${key} = ?`,n);
  }
  if(query.documento){
    const v=String(query.documento).trim().slice(0,60);
    add(`${opts.alias||'v'}.numero_documento ILIKE ?`,`%${v.replace(/[\\%_]/g,s=>'\\'+s)}%`);
    clauses[clauses.length-1]+=" ESCAPE '\\'";
  }
  return {params,where:clauses.length?'WHERE '+clauses.join(' AND '):'',clauses};
}
module.exports={asyncHandler,dateOrNull,intOrNull,filters};
